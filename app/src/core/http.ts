// Minimal HTTP abstraction so adapters can be tested with a fake client.
// In the app, React Native's fetch keeps cookies in the native cookie store.
// Note: RN fetch always follows redirects, so check `url` (the final URL) instead of a 302.

export interface HttpResponse {
  status: number;
  url: string; // final URL after redirects
  text(): Promise<string>;
}

export interface HttpClient {
  get(url: string, headers?: Record<string, string>): Promise<HttpResponse>;
  postForm(url: string, form: Record<string, string>, headers?: Record<string, string>): Promise<HttpResponse>;
}

export function createFetchClient(): HttpClient {
  // TODO: implement with global fetch (credentials: 'include'), a normal mobile user-agent and a timeout.
  throw new Error('TODO: createFetchClient');
}
