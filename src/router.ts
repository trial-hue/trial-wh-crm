import { createRouter, createWebHistory } from 'vue-router'
import RepDay from './views/RepDay.vue'
import VisitCapture from './views/VisitCapture.vue'
import TalkingPoints from './views/TalkingPoints.vue'
import ManagerView from './views/ManagerView.vue'
import AccountPage from './views/AccountPage.vue'
import RepPage from './views/RepPage.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'day', component: RepDay },
    { path: '/visit', name: 'visit', component: VisitCapture },
    { path: '/talking-points', name: 'talk', component: TalkingPoints },
    { path: '/manager', name: 'manager', component: ManagerView },
    { path: '/accounts/:id', name: 'account', component: AccountPage },
    { path: '/reps/:id', name: 'rep', component: RepPage },
  ],
  scrollBehavior: () => ({ top: 0 }),
})
