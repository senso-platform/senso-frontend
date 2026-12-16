import axios from 'axios'

export const apiBase = '/api/v1'

export const apiClient = axios.create({
  baseURL: apiBase,
  timeout: 15_000,
  headers: {
    Accept: 'application/json, application/problem+json',
    'Content-Type': 'application/json',
  },
  responseType: 'json',
})
