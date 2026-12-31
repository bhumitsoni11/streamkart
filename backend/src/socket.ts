import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { logger } from './utils/logger';
import { firebaseAuth } from './config/firebase';
import { corsOriginValidator } from './config/cors';
import { User } from './models/User';
import { Order } from './models/Order';
import { BundleOrder } from './models/BundleOrder';
import { Message } from './models/Message';

let io: Server;

// Online presence mapping: userId -> { socketIds: Set<string>, lastSeen: Date }
const onlineUsers = new Map<string, { socketIds: Set<string>; lastSeen: Date }>();

export const verifySocketOrderAccess = async (
  userId: string,
  userRole: string,
  orderId: string
): Promise<{ allowed: boolean; order: any | null; reason?: string }> => {
  if (!orderId || !userId) {
    return { allowed: false, order: null, reason: 'Invalid order reference' };
  }

  let order: any = await Order.findById(orderId).select('user seller').lean();
  if (!order) {
    order = await BundleOrder.findById(orderId).select('user seller').lean();
  }

  if (!order) {
    return { allowed: false, order: null, reason: 'Order not found' };
  }

  const buyerId = order.user?.toString();
  const sellerId = order.seller?.toString();
  const isAdmin = userRole === 'admin';

  if (userId !== buyerId && userId !== sellerId && !isAdmin) {
    return { allowed: false, order: null, reason: 'Unauthorized room access' };
  }

  return { allowed: true, order };
};

export const canViewUserPresence = async (
  requesterId: string,
  requesterRole: string,
  targetUserId: string
): Promise<boolean> => {
  if (!requesterId || !targetUserId) return false;
  if (requesterRole === 'admin' || requesterId === targetUserId) return true;

  const [sharedOrder, sharedBundleOrder] = await Promise.all([
    Order.exists({
      $or: [
        { user: requesterId, seller: targetUserId },
        { user: targetUserId, seller: requesterId },
      ],
    }),
    BundleOrder.exists({
      $or: [
        { user: requesterId, seller: targetUserId },
        { user: targetUserId, seller: requesterId },
      ],
    }),
  ]);

  return Boolean(sharedOrder || sharedBundleOrder);
};

export const initSocket = (httpServer: HttpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: corsOriginValidator,
      credentials: true,
      methods: ['GET', 'POST'],
    },
  });

  // Authentication Middleware
  io.use(async (socket: Socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token || typeof token !== 'string' || token === 'TEST_TOKEN') {
        return next(new Error('Authentication error: Valid token required'));
      }

      const decodedToken = await firebaseAuth.verifyIdToken(token);
      if (!decodedToken?.uid) {
        return next(new Error('Authentication error: Invalid token'));
      }

      const dbUser = await User.findOne({ firebaseUid: decodedToken.uid });
      if (!dbUser) {
        return next(new Error('Authentication error: User record not found'));
      }

      if (dbUser.suspensionExpiry && new Date(dbUser.suspensionExpiry) > new Date()) {
        return next(new Error('Authentication error: Account suspended'));
      }

      socket.data.user = {
        _id: dbUser._id.toString(),
        firebaseUid: dbUser.firebaseUid,
        name: dbUser.name,
        email: dbUser.email,
        role: dbUser.role,
      };
      next();
    } catch (err) {
      logger.warn('Socket authentication error');
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const userId = socket.data.user?._id;
    const userRole = socket.data.user?.role || 'user';
    const joinedOrderRooms = new Set<string>();
    logger.info(`Socket connected: ${socket.id} (User: ${userId})`);

    // Track online presence
    if (userId) {
      let userPresence = onlineUsers.get(userId);
      if (!userPresence) {
        userPresence = { socketIds: new Set(), lastSeen: new Date() };
        onlineUsers.set(userId, userPresence);
      }
      userPresence.socketIds.add(socket.id);

      // Join personal room for user-specific events
      socket.join(`user_${userId}`);

      // Join admin room for admin-only real-time alerts
      if (userRole === 'admin') {
        socket.join('admins');
      }
    }

    // Join Order Room with strict authorization check
    socket.on('join_order', async (orderId: string) => {
      try {
        const access = await verifySocketOrderAccess(userId, userRole, orderId);
        if (!access.allowed || !access.order) {
          logger.warn(`Unauthorized room join attempt by ${userId} for order ${orderId}`);
          socket.emit('socket_error', { message: access.reason || 'Unauthorized room access' });
          return;
        }

        const roomName = `order_${orderId}`;
        socket.join(roomName);
        joinedOrderRooms.add(roomName);
        logger.info(`User ${userId} joined room: ${roomName}`);
        socket.emit('joined_room', { orderId, room: roomName });

        // Notify room participants of user presence (scoped only to this authorized order room)
        socket.to(roomName).emit('user_presence', {
          userId,
          status: 'online',
          lastSeen: new Date(),
        });

        // Send counterparty presence directly to the joining socket
        const counterpartyId =
          access.order.user?.toString() === userId
            ? access.order.seller?.toString()
            : access.order.user?.toString();
        if (counterpartyId) {
          const presence = getOnlineUserPresence(counterpartyId);
          socket.emit('user_presence_status', {
            userId: counterpartyId,
            status: presence.isOnline ? 'online' : 'offline',
            lastSeen: presence.lastSeen,
          });
        }
      } catch (error: any) {
        logger.error(`Error joining room order_${orderId}:`, error?.message || error);
      }
    });

    // Leave Order Room
    socket.on('leave_order', (orderId: string) => {
      if (!orderId) return;
      const roomName = `order_${orderId}`;
      socket.leave(roomName);
      joinedOrderRooms.delete(roomName);
      logger.info(`User ${userId} left room: ${roomName}`);
    });

    // Typing Indicators (authorized order participants only)
    socket.on('typing', async ({ orderId, isTyping }: { orderId: string; isTyping: boolean }) => {
      try {
        if (!orderId) return;
        const roomName = `order_${orderId}`;
        if (!socket.rooms.has(roomName)) {
          const access = await verifySocketOrderAccess(userId, userRole, orderId);
          if (!access.allowed) {
            socket.emit('socket_error', { message: 'Unauthorized typing event' });
            return;
          }
        }
        socket.to(roomName).emit('user_typing', {
          userId,
          isTyping: Boolean(isTyping),
        });
      } catch (err) {
        logger.error('Error handling typing event:', err);
      }
    });

    // Mark Messages as Seen with authorization check
    socket.on('mark_seen', async ({ orderId }: { orderId: string }) => {
      try {
        if (!orderId) return;
        const roomName = `order_${orderId}`;
        if (!socket.rooms.has(roomName)) {
          const access = await verifySocketOrderAccess(userId, userRole, orderId);
          if (!access.allowed) {
            socket.emit('socket_error', { message: 'Unauthorized mark_seen access' });
            return;
          }
        }

        const now = new Date();
        await Message.updateMany(
          { orderId, senderId: { $ne: userId }, status: { $ne: 'seen' } },
          { $set: { status: 'seen', seenAt: now } }
        );

        io.to(roomName).emit('messages_seen', {
          userId,
          orderId,
          seenAt: now,
        });
      } catch (err) {
        logger.error('Error marking messages seen via socket:', err);
      }
    });

    // Presence Query (authorized counterparties or admin only)
    socket.on('get_presence', async (targetUserId: string, callback?: Function) => {
      try {
        const permitted = await canViewUserPresence(userId, userRole, targetUserId);
        if (!permitted) {
          if (typeof callback === 'function') {
            callback({ userId: targetUserId, status: 'offline', lastSeen: null });
          }
          return;
        }
        const presence = onlineUsers.get(targetUserId);
        const isOnline = Boolean(presence && presence.socketIds.size > 0);
        const statusData = {
          userId: targetUserId,
          status: isOnline ? 'online' : 'offline',
          lastSeen: presence?.lastSeen || null,
        };
        if (typeof callback === 'function') {
          callback(statusData);
        } else {
          socket.emit('user_presence_status', statusData);
        }
      } catch (err) {
        logger.error('Error checking user presence:', err);
      }
    });

    // Disconnect Handler
    socket.on('disconnect', () => {
      logger.info(`Socket disconnected: ${socket.id} (User: ${userId})`);
      if (userId) {
        const userPresence = onlineUsers.get(userId);
        if (userPresence) {
          userPresence.socketIds.delete(socket.id);
          if (userPresence.socketIds.size === 0) {
            userPresence.lastSeen = new Date();
            // Emit offline presence only to order rooms this socket belonged to
            for (const room of joinedOrderRooms) {
              socket.to(room).emit('user_presence', {
                userId,
                status: 'offline',
                lastSeen: userPresence.lastSeen,
              });
            }
          }
        }
      }
    });
  });

  return io;
};

export const getIO = () => {
  if (!io) {
    throw new Error('Socket.io not initialized!');
  }
  return io;
};

export const getOnlineUserPresence = (userId: string) => {
  const presence = onlineUsers.get(userId);
  return {
    isOnline: !!presence && presence.socketIds.size > 0,
    lastSeen: presence?.lastSeen || null,
  };
};
