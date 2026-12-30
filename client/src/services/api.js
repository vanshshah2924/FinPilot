
import axios from "axios";

const API = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
});

// Automatically attach JWT token to every request
API.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Do not force Content-Type globally.
    // Axios will set the correct multipart boundary for FormData.
    return config;
  },
  (error) => Promise.reject(error)
);

export default API;
