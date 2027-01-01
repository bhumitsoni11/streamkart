import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { HiStar, HiOutlineStar } from 'react-icons/hi';
import Button from './Button';

const ReviewModal = ({ isOpen, onClose, onSubmit, otherUserName, bundleProducts }) => {
  // If bundleProducts is provided, it's a bundle review
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [reviewComment, setReviewComment] = useState('');
  
  // For bundles
  const [productRatings, setProductRatings] = useState({});

  const handleProductRating = (productId, val) => {
    setProductRatings(prev => ({ ...prev, [productId]: val }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (bundleProducts && bundleProducts.length > 0) {
      onSubmit({ rating, comment: reviewComment, productRatings });
    } else {
      onSubmit({ rating, comment: reviewComment });
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div 
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-[#0F172A]/40 backdrop-blur-md flex items-center justify-center p-4 overflow-hidden"
        >
          <motion.div 
            initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }}
            className="bg-white rounded-[24px] shadow-[0_20px_60px_-12px_rgba(0,0,0,0.15)] w-full max-w-md border border-[#E2E8F0] relative overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-400 to-orange-500 z-10" />
            
            <div className="p-6 pb-2 shrink-0">
              <div className="w-10 h-10 bg-[#0F0F12] border border-white/[0.08] rounded-[10px] flex items-center justify-center mb-3">
                <HiStar className="w-5 h-5 text-[#00C853]" />
              </div>
              <h2 className="text-lg font-semibold text-[#F4F4F5] mb-1 tracking-tight">Rate this purchase</h2>
              <p className="text-[#A1A1AA] text-sm mb-4">Share feedback on your experience with {otherUserName || 'StreamKart'}</p>
            </div>
            
            <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden p-6 pt-0 space-y-5">
              <div className="shrink-0">
                <label className="block text-xs font-medium text-[#A1A1AA] mb-2">Overall rating</label>
                <div className="flex justify-center gap-2 bg-[#0F0F12] py-3 rounded-[10px] border border-white/[0.08]">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={`Rate ${star} stars`}
                      className="rounded-[6px] p-1 transition-colors cursor-pointer"
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      onClick={() => setRating(star)}
                    >
                      {star <= (hoverRating || rating) ? (
                        <HiStar className="w-7 h-7 text-amber-400" />
                      ) : (
                        <HiOutlineStar className="w-7 h-7 text-[#71717A]" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {bundleProducts && bundleProducts.length > 0 && (
                <div className="flex flex-col min-h-0">
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-2">Product ratings</label>
                  <div className="space-y-2.5 overflow-y-auto pr-1 shrink">
                    {bundleProducts.map(bp => {
                      const pId = bp.product?._id;
                      const pTitle = bp.product?.title;
                      const currentRating = productRatings[pId] || 0;
                      return (
                        <div key={pId} className="flex items-center justify-between bg-[#0F0F12] p-2.5 rounded-[10px] border border-white/[0.08]">
                          <span className="text-xs font-medium text-[#F4F4F5] truncate pr-3">{pTitle}</span>
                          <div className="flex gap-0.5 shrink-0">
                            {[1, 2, 3, 4, 5].map(star => (
                              <button
                                key={star}
                                type="button"
                                aria-label={`Rate ${pTitle} ${star} stars`}
                                className="rounded-[4px] p-0.5 transition-colors cursor-pointer"
                                onClick={() => handleProductRating(pId, star)}
                              >
                                {star <= currentRating ? (
                                  <HiStar className="w-4 h-4 text-amber-400" />
                                ) : (
                                  <HiOutlineStar className="w-4 h-4 text-[#71717A]" />
                                )}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="shrink-0">
                <label className="block text-xs font-medium text-[#A1A1AA] mb-2">Write a review (optional)</label>
                <textarea rows="2" value={reviewComment} onChange={e=>setReviewComment(e.target.value)} placeholder="Share details about quality or fulfilment" className="w-full px-3.5 py-2.5 bg-[#0F0F12] border border-white/10 rounded-[10px] focus:ring-2 focus:ring-[#00C853]/20 focus:border-[#00C853] focus:outline-none transition-colors resize-none text-[#F4F4F5] text-sm placeholder-[#71717A]"></textarea>
              </div>

              <div className="flex gap-3 pt-2 shrink-0">
                <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>Skip</Button>
                <Button type="submit" className="flex-1">Submit Review</Button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default ReviewModal;
