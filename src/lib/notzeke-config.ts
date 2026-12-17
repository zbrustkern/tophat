export function issuerFor(project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) {
  if (process.env.NEXT_PUBLIC_NOTZEKE_SIGNIN !== 'enabled') return null;
  if (project === 'tophat-financial') return 'https://notzeke.com';
  if (project === 'planner-cac2a') return 'https://staging.notzeke.com';
  if (project === 'demo-tophat-local' && process.env.NODE_ENV !== 'production') return 'http://localhost:3100';
  return null;
}
