// ADAPT: your existing Axios instance (attaches the JWT)
import api from './api';

const unwrap = (p) =>
  p.then((r) => r.data).catch((err) => {
    throw new Error(err.response?.data?.message || err.message || 'Something went wrong');
  });

export const getProfile = () => unwrap(api.get('/profile'));
export const updateProfile = (data) => unwrap(api.patch('/profile', data));
export const uploadAvatar = (file) => {
  const form = new FormData();
  form.append('avatar', file);
  return unwrap(api.post('/profile/avatar', form, { headers: { 'Content-Type': 'multipart/form-data' } }));
};
export const removeAvatar = () => unwrap(api.delete('/profile/avatar'));
