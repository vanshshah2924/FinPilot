import api from './api'; // ADAPT

const unwrap = (p) =>
  p.then((r) => r.data).catch((err) => {
    throw new Error(err.response?.data?.message || err.message || 'Something went wrong');
  });

export const getSettings = () => unwrap(api.get('/settings'));
export const updateSettings = (data) => unwrap(api.patch('/settings', data));
