import { inject, type InjectionKey } from 'vue'
import type { CrmStore } from './data/store'
import type { Api } from './data/apiClient'

export const STORE_KEY: InjectionKey<CrmStore> = Symbol('store')
export const API_KEY: InjectionKey<Api> = Symbol('api')

export function useStore(): CrmStore {
  const store = inject(STORE_KEY)
  if (!store) throw new Error('Store not provided')
  return store
}

export function useApi(): Api {
  const api = inject(API_KEY)
  if (!api) throw new Error('Api not provided')
  return api
}
