import type { AxiosResponse } from 'axios'
import { apiClient } from '../../../shared/api/client'
import type { operations } from '../../../shared/api/generated/schema'

export type RegisterRequest = operations['register']['requestBody']['content']['application/json']
export type RegisteredUser = operations['register']['responses'][201]['content']['application/json']

export async function register(request: RegisterRequest): Promise<RegisteredUser> {
  const response = await apiClient.post<RegisteredUser, AxiosResponse<RegisteredUser>, RegisterRequest>(
    '/auth/register',
    request,
    { validateStatus: (status) => status === 201 },
  )

  return response.data
}
