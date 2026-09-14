// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

export const environment = {
    production: false,
    serverUrl: 'http://localhost:3000',
    supabaseUrl: 'https://wmlbhbojalovbyswqhmd.supabase.co',
    // eslint-disable-next-line max-len -- JWT can't be wrapped
    supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndtbGJoYm9qYWxvdmJ5c3dxaG1kIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg4NzcwNjMsImV4cCI6MjEwNDQ1MzA2M30.UsIhvDw1X_VzOWpfiAM3xY3aSVGJGl8GCL5T6tG7aA8',
};

/*
 * For easier debugging in development mode, you can import the following file
 * to ignore zone related error stack frames such as `zone.run`, `zoneDelegate.invokeTask`.
 *
 * This import should be commented out in production mode because it will have a negative impact
 * on performance if an error is thrown.
 */
// import 'zone.js/plugins/zone-error';  // Included with Angular CLI.
