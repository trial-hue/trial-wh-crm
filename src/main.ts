import { createApp } from 'vue'
import 'leaflet/dist/leaflet.css'
import './style.css'
import App from './App.vue'
import { router } from './router'
import { createStore } from './data/store'
import { SupabaseRestSource } from './data/supabaseSource'
import { httpApi } from './data/apiClient'
import { API_KEY, STORE_KEY } from './keys'

const store = createStore(new SupabaseRestSource(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY))
void store.load()

createApp(App).provide(STORE_KEY, store).provide(API_KEY, httpApi).use(router).mount('#app')
