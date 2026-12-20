// Lets Node load the TypeScript sources directly: the packages import each
// other without file extensions, as the bundler allows.
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (error) {
    if (!/^\.\.?\//.test(specifier) || error?.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    for (const suffix of ['.ts', '/index.ts']) {
      try { return await next(specifier + suffix, context); } catch { /* try the next form */ }
    }
    throw error;
  }
}
