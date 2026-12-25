import { Routes } from '@angular/router';
import { Designer } from './components/UI/designer/designer';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    component: Designer,
  },
  {
    path: '**',
    redirectTo: '',
  },
];
