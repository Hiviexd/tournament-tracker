# Notes

- Route files are typechecked. When augmenting `express.Request` in `packages/types/express.d.ts`, never redeclare a property that another `@types/*` package already declares (e.g. multer's `files`) with a narrower type: it makes every controller incompatible with Express's `RequestHandler` and surfaces as a misleading `ErrorRequestHandler` overload error in the routers.
- `requireScopes` is a middleware that checks if the user has the required scopes to access the route.
  - It should be added before any auth middleware, ideally it should be the first middleware in the route definition.
  - Adding `requireScopes` to a route makes it accessible via API key. By default, no routes are accessible via API key unless `requireScopes` is added.
