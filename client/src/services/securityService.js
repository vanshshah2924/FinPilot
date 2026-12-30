
import api from './api';

const unwrap = (promise) =>
  promise.then((response) => response.data).catch((err) => {
    throw new Error(
      err.response?.data?.message ||
      err.message ||
      'Something went wrong'
    );
  });

export const changePassword = (currentPassword, newPassword) =>
  unwrap(
    api.patch('/auth/change-password', {
      currentPassword,
      newPassword,
    })
  );

export const sendVerificationEmail = () =>
  unwrap(api.post('/auth/send-verification'));

export const verifyEmail = (token) =>
  unwrap(api.post('/auth/verify-email', { token }));

export const forgotPassword = (email) =>
  unwrap(api.post('/auth/forgot-password', { email }));

export const resetPassword = (token, newPassword) =>
  unwrap(
    api.post('/auth/reset-password', {
      token,
      newPassword,
    })
  );
