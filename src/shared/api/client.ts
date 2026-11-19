import axios from 'axios'

export const apiClient = axios.create({
  baseURL: '/api/v1',
  timeout: 15_000,
  headers: {
    Accept: 'application/json, application/problem+json',
    'Content-Type': 'application/json',
  },
  responseType: 'json',
})
