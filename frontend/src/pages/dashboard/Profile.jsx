import { useState, useRef } from 'react';
import useAuthStore from '../../store/authStore';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Avatar from '../../components/ui/Avatar';
import toast from 'react-hot-toast';
import { apiPut } from '../../services/api';
import ImageCropperModal from '../../components/ui/ImageCropperModal';
import NotificationSettingsCard from '../../components/common/NotificationSettingsCard';

const Profile = () => {
  const { user, setUser } = useAuthStore();
  const [name, setName] = useState(user?.name || '');
  const [email] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [isSaving, setIsSaving] = useState(false);

  const fileInputRef = useRef(null);
  const [imageSrc, setImageSrc] = useState(null);
  const [isUploading, setIsUploading] = useState(false);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await apiPut('/auth/profile', { name, phone });
      setUser(res.data);
      toast.success('Profile updated.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to update profile');
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.addEventListener('load', () => setImageSrc(reader.result?.toString() || ''));
      reader.readAsDataURL(file);
      e.target.value = '';
    }
  };

  const handleCropComplete = async (croppedBlob) => {
    setImageSrc(null);
    setIsUploading(true);
    const toastId = toast.loading('Updating profile photo...');
    try {
      const base64data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(croppedBlob);
      });

      const res = await apiPut('/auth/profile', { avatar: base64data });
      setUser(res.data);
      toast.success('Profile photo updated.', { id: toastId });
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || 'Failed to save photo', { id: toastId });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <div className="pb-5 border-b border-white/[0.08]">
        <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A] mb-1">
          Account Settings
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
          Profile &amp; Preferences
        </h1>
      </div>

      <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row items-center gap-6 mb-8 pb-6 border-b border-white/[0.08]">
          <div className="relative group">
            <Avatar src={user?.avatar} name={user?.name} size="xl" />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="absolute inset-0 bg-[#0A0A0C]/65 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-xs font-medium text-[#F4F4F5]"
            >
              Change
            </button>
          </div>

          <div className="text-center sm:text-left">
            <h2 className="text-lg font-semibold text-[#F4F4F5]">{user?.name || 'Account User'}</h2>
            <p className="text-sm text-[#A1A1AA] mb-3">{user?.email}</p>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              ref={fileInputRef}
              onChange={handleFileChange}
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
            >
              {isUploading ? 'Uploading...' : 'Change Photo'}
            </Button>
          </div>
        </div>

        <div className="space-y-5">
          <Input
            label="Full Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            label="Email Address"
            value={email}
            disabled
          />
          <Input
            label="Phone Number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 9876543210"
          />

          <div className="pt-2 flex justify-end">
            <Button onClick={handleSave} loading={isSaving}>
              Save Profile
            </Button>
          </div>
        </div>
      </div>

      {imageSrc && (
        <ImageCropperModal
          isOpen={!!imageSrc}
          onClose={() => setImageSrc(null)}
          imageSrc={imageSrc}
          onCropComplete={handleCropComplete}
          onCancel={() => setImageSrc(null)}
        />
      )}

      <NotificationSettingsCard />
    </div>
  );
};

export default Profile;
