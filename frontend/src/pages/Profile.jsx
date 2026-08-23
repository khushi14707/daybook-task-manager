import { useState } from "react";
import toast from "react-hot-toast";
import AppLayout from "../components/AppLayout";
import { useAuth } from "../context/AuthContext";
import API from "../services/api.jsx";

const Profile = () => {
  const { user, updateUser, changePassword } = useAuth();
  const [name, setName] = useState(user?.name || "");
  const [username, setUsername] = useState(user?.username || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [occupation, setOccupation] = useState(user?.occupation || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [saving, setSaving] = useState(false);

  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  const initials = (user?.name || "?").trim().charAt(0).toUpperCase();

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Name cannot be empty");
      return;
    }

    setSaving(true);
    try {
      const res = await API.put("/auth/profile", {
        name: name.trim(),
        username: username.trim(),
        phone: phone.trim(),
        occupation: occupation.trim(),
        bio,
      });
      updateUser(res.data);
      toast.success("Profile updated");
    } catch (err) {
      toast.error(err.response?.data?.message || "Update failed");
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      toast.error("Fill both password fields");
      return;
    }

    setChangingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      toast.success("Password updated");
      setCurrentPassword("");
      setNewPassword("");
      setShowPasswordForm(false);
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to change password");
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <AppLayout>
      <div className="content-header">
        <div>
          <h2>Your profile</h2>
        </div>
      </div>

      <div className="profile-card-light">
        <div className="profile-header">
          <div className="avatar-circle">{initials}</div>
          <div>
            <h3>{user?.name}</h3>
            <p>{user?.email}</p>
          </div>
        </div>

        <form onSubmit={handleUpdate}>
          <div className="profile-grid">
            <div>
              <label className="field-label">Name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Username</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Choose a username"
              />
            </div>
            <div>
              <label className="field-label">Phone number</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 9876543210"
              />
            </div>
            <div>
              <label className="field-label">Occupation</label>
              <input
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
                placeholder="Student, Developer..."
              />
            </div>
          </div>

          <div>
            <label className="field-label">Description</label>
            <textarea value={bio} onChange={(e) => setBio(e.target.value)} />
          </div>

          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Saving..." : "Save changes"}
          </button>
        </form>

        <div className="password-section">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setShowPasswordForm((s) => !s)}
          >
            {showPasswordForm ? "Cancel" : "Change password"}
          </button>

          {showPasswordForm && (
            <form onSubmit={handlePasswordChange} className="password-form">
              <div>
                <label className="field-label">Current password</label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">New password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
              <button type="submit" className="btn-primary" disabled={changingPassword}>
                {changingPassword ? "Updating..." : "Update password"}
              </button>
            </form>
          )}
        </div>
      </div>
    </AppLayout>
  );
};

export default Profile;