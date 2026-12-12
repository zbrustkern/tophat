'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import type { Plan } from '@/types/chart';
import { planHref, planLocationIdentity } from '@/hooks/usePlanNavigation';

const leaveMessage = 'Leave this plan? Your unsaved changes will be lost.';
const positionKey = '__tophatHistoryPosition';
let activeDirtyEditor: object | null = null;
let allowUnload = false;
let historyInstalled = false;

export function confirmPlanNavigation() {
  return activeDirtyEditor === null || window.confirm(leaveMessage);
}

export function installPlanNavigationHistory() {
  if (historyInstalled) return;
  historyInstalled = true;

  const { history } = window;
  const push = history.pushState.bind(history);
  const replace = history.replaceState.bind(history);
  let position = history.state?.[positionKey] ?? 0;
  let address = window.location.href;
  let restoring = false;
  replace({ ...history.state, [positionKey]: position }, '');
  history.pushState = (data, unused, url) => {
    push({ ...data, [positionKey]: position + 1 }, unused, url);
    position += 1;
    address = window.location.href;
  };
  history.replaceState = (data, unused, url) => {
    replace({ ...data, [positionKey]: position }, unused, url);
    address = window.location.href;
  };

  window.addEventListener('popstate', event => {
    const target = event.state?.[positionKey] as number | undefined;
    if (restoring) {
      restoring = false;
      return;
    }
    const current = new URL(address);
    if (window.location.pathname !== current.pathname || window.location.search !== current.search) {
      if (!confirmPlanNavigation()) {
        event.stopImmediatePropagation();
        const offset = target === undefined ? 1 : position - target;
        if (offset !== 0) {
          restoring = true;
          history.go(offset);
        }
        return;
      }
    }
    position = target ?? position;
    address = window.location.href;
  }, { capture: true });

  document.addEventListener('click', event => {
    if (activeDirtyEditor === null || !(event.target instanceof Element) || event.defaultPrevented || event.button !== 0 ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link = event.target.closest<HTMLAnchorElement>('a[href]');
    if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    const url = new URL(link.href);
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== window.location.origin ||
        (url.pathname === window.location.pathname && url.search === window.location.search)) return;
    if (!confirmPlanNavigation()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    // A same-origin full-page link was already approved by this click.
    allowUnload = true;
    window.setTimeout(() => { allowUnload = false; }, 0);
  }, { capture: true });
}

export function usePlanEditorNavigation(isDirty: boolean) {
  const router = useRouter();
  const token = useRef({});
  const enteredAt = useRef<string | null>(null);

  useEffect(() => {
    const { pathname, search } = window.location;
    enteredAt.current = planLocationIdentity(pathname, search);
    return () => { enteredAt.current = null; };
  }, []);

  useEffect(() => {
    if (!isDirty) return;
    const editor = token.current;
    activeDirtyEditor = editor;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (allowUnload) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      if (activeDirtyEditor === editor) activeDirtyEditor = null;
    };
  }, [isDirty]);

  function navigate(href: string) {
    if (confirmPlanNavigation()) router.push(href);
  }

  function openSavedPlan(plan: Plan) {
    const { pathname, search, hash } = window.location;
    if (enteredAt.current !== planLocationIdentity(pathname, search)) return;
    router.push(`${planHref(pathname, search, plan.id)}${hash}`);
  }

  return { navigate, openSavedPlan };
}
