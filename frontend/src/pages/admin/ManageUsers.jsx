import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';
import { HiSearch, HiOutlineTrash, HiUsers } from 'react-icons/hi';
import { getUsers, updateUserRole, deleteUser } from '../../services/admin.service';
import Badge from '../../components/ui/Badge';
import Select from '../../components/ui/Select';
import DataTable from '../../components/ui/DataTable';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Avatar from '../../components/ui/Avatar';

const ManageUsers = () => {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [userToDelete, setUserToDelete] = useState(null);

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['adminUsers'],
    queryFn: async () => {
      const response = await getUsers(1, 100);
      return response.data || [];
    },
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, newRole }) => updateUserRole(userId, newRole),
    onSuccess: () => {
      toast.success('Account role updated');
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] });
    },
    onError: () => toast.error('Failed to update role'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => deleteUser(id),
    onSuccess: () => {
      toast.success('Account removed');
      setUserToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Failed to delete user');
    },
  });

  const filteredUsers = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return users.filter((u) => {
      const matchesSearch =
        !q ||
        u.name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.phone?.toLowerCase().includes(q) ||
        u._id?.toLowerCase().includes(q);
      const matchesRole = roleFilter === 'all' || u.role === roleFilter;
      return matchesSearch && matchesRole;
    });
  }, [users, searchQuery, roleFilter]);

  const columns = [
    {
      key: 'user',
      label: 'Customer',
      render: (row) => (
        <div className="flex items-center gap-3 min-w-0">
          <Avatar src={row.avatar} name={row.name} size="sm" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#F4F4F5] truncate max-w-[200px]">
              {row.name || 'Unnamed User'}
            </p>
            <p className="text-xs text-[#71717A] truncate max-w-[240px]">{row.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'Account Role',
      render: (row) => (
        <div className="flex items-center gap-2">
          <Badge variant={row.role === 'admin' ? 'purple' : 'neutral'}>
            {row.role || 'user'}
          </Badge>
          {row.role !== 'admin' && (
            <button
              type="button"
              onClick={() => roleMutation.mutate({ userId: row._id, newRole: 'admin' })}
              className="text-xs text-[#A78BFA] hover:underline"
            >
              Promote
            </button>
          )}
          {row.role === 'admin' && (
            <button
              type="button"
              onClick={() => roleMutation.mutate({ userId: row._id, newRole: 'user' })}
              className="text-xs text-[#71717A] hover:text-[#F4F4F5]"
            >
              Set Customer
            </button>
          )}
        </div>
      ),
    },
    {
      key: 'joined',
      label: 'Joined',
      render: (row) => (
        <span className="text-xs font-mono text-[#A1A1AA] tabular-nums">
          {row.createdAt ? dayjs(row.createdAt).format('MMM DD, YYYY') : '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Remove',
      align: 'right',
      render: (row) => (
        <button
          type="button"
          onClick={() => setUserToDelete(row)}
          className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors"
          aria-label={`Delete ${row.email}`}
        >
          <HiOutlineTrash className="w-4 h-4" />
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#8B5CF6] mb-1">
            Accounts
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
            Customers
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Directory of registered Firebase customer and administrator accounts.
          </p>
        </div>
        <span className="text-xs font-mono text-[#A1A1AA]">{users.length} accounts</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-8 relative">
          <HiSearch className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by customer name, email, or phone..."
            className="w-full pl-9 pr-3.5 py-2.5 bg-[#16161A] border border-white/[0.08] rounded-lg text-sm text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#7C3AED]"
          />
        </div>
        <div className="sm:col-span-4">
          <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="all">All Roles</option>
            <option value="user">Customer</option>
            <option value="admin">Administrator</option>
          </Select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredUsers}
        isLoading={isLoading}
        emptyIcon={HiUsers}
        emptyTitle="No customers found"
        emptyDescription="Adjust search or role filter."
      />

      <ConfirmDialog
        isOpen={!!userToDelete}
        onClose={() => setUserToDelete(null)}
        onConfirm={() => deleteMutation.mutate(userToDelete._id)}
        title="Remove User Account"
        description={`Delete account for ${userToDelete?.email}? Historical orders keep customer references safely.`}
        confirmLabel="Remove Account"
        loading={deleteMutation.isPending}
      />
    </div>
  );
};

export default ManageUsers;
