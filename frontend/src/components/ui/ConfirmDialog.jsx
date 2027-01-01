import Modal from './Modal';
import Button from './Button';
import { HiExclamation } from 'react-icons/hi';

const ConfirmDialog = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirm action',
  description = 'This action cannot be undone.',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
}) => (
  <Modal
    isOpen={isOpen}
    onClose={onClose}
    title={title}
    size="sm"
    footer={
      <>
        <Button variant="secondary" size="sm" onClick={onClose} disabled={loading}>
          {cancelLabel}
        </Button>
        <Button variant={variant} size="sm" onClick={onConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </>
    }
  >
    <div className="flex items-start gap-3.5">
      <div className="w-9 h-9 rounded-[8px] bg-rose-500/12 border border-rose-500/25 flex items-center justify-center text-rose-400 flex-shrink-0">
        <HiExclamation className="w-5 h-5" />
      </div>
      <p className="text-sm text-[#A1A1AA] leading-relaxed">{description}</p>
    </div>
  </Modal>
);

export default ConfirmDialog;
