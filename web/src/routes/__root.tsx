import { createRootRoute, Link } from '@tanstack/react-router';
import { MainLayout } from '../layouts/MainLayout';

export const Route = createRootRoute({ component: MainLayout, notFoundComponent: MissingPage });

function focusHeading(heading: HTMLHeadingElement | null) {
  heading?.focus();
}

function MissingPage() {
  return <main className="page-frame">
    <h1 tabIndex={-1} ref={focusHeading}>找不到这个页面</h1>
    <Link to="/day" className="button-secondary">返回日计划</Link>
  </main>;
}
