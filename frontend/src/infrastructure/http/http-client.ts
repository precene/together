import axios from 'axios'

import { frontendConfig } from '#/config/env'

export const httpClient = axios.create({
  baseURL: frontendConfig.apiUrl,
  headers: {
    Accept: 'application/json',
  },
  timeout: 10_000,
})
