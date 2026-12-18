// Lets unit tests import shared lib files that use extensionless relative imports (as the website and app bundlers
// allow): "./format" resolves to "./format.ts". Test-only; registered by scripts/run-unit-tests.mjs.
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
  export async function resolve(spec, ctx, next) {
    try { return await next(spec, ctx); }
    catch (e) {
      if ((spec.startsWith('./') || spec.startsWith('../')) && !/\\.[cm]?[jt]sx?$/.test(spec)) return next(spec + '.ts', ctx);
      throw e;
    }
  }`));
