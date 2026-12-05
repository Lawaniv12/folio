# EbookFormatter

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.1.3.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Supabase authentication redirects

The authentication flow uses the existing Supabase client and its persisted browser session. In the Supabase dashboard, configure the Auth URL settings before using registration or password recovery:

- Set the **Site URL** to the deployed application origin.
- Add the local and deployed `/auth/callback` and `/reset-password` URLs to **Redirect URLs**. For local development, these are `http://localhost:4200/auth/callback` and `http://localhost:4200/reset-password`.
- Enable email confirmation if new users must verify their address before signing in. The app directs confirmation emails to `/auth/callback` and reset emails to `/reset-password`.
- Ensure the email confirmation and password recovery email templates use Supabase’s redirect target so the configured application route receives the verification link.

Redirect URLs must match the actual application origins. The frontend cannot enable email confirmation or change Supabase project email-template settings.

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
