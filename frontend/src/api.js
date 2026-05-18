import axios from 'axios';

// Dynamically construct API base URL based on current hostname
const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
const port = 5000;
const baseURL = `http://${host}:${port}/api`;

const apiClient = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' }
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('predefine_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const login = (credentials) => apiClient.post('/auth/login', credentials);
export const changePassword = (payload) => apiClient.post('/auth/change-password', payload);
export const fetchReplies = (params) => apiClient.get('/replies', { params });
export const searchReplies = (query) => apiClient.post('/replies/search', { query });
export const createReply = (payload) => apiClient.post('/replies', payload);
export const updateReply = (id, payload) => apiClient.put(`/replies/${id}`, payload);
export const deleteReply = (id) => apiClient.delete(`/replies/${id}`);

// User management (admin / user.manage only)
export const listUsers = () => apiClient.get('/users');
export const createUser = (payload) => apiClient.post('/users', payload);
export const updateUser = (id, payload) => apiClient.put(`/users/${id}`, payload);
export const deleteUser = (id) => apiClient.delete(`/users/${id}`);
