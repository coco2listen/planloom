import { createRootRoute } from '@tanstack/react-router';
import { MainLayout } from '../layouts/MainLayout';
import { RouteRecovery } from '../pages/RouteRecovery';

export const Route = createRootRoute({ component: MainLayout, notFoundComponent: RouteRecovery });
