import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';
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
export const fetchReplies = (params) => apiClient.get('/replies', { params });
export const searchReplies = (query) => apiClient.post('/replies/search', { query });
export const createReply = (payload) => apiClient.post('/replies', payload);
export const updateReply = (id, payload) => apiClient.put(`/replies/${id}`, payload);
export const deleteReply = (id) => apiClient.delete(`/replies/${id}`);
