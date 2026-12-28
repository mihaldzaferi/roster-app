import { Redirect } from 'expo-router';

/** Unknown addresses open Home. On the web the page can be served from any path (see scripts/single-file-web.mjs). */
export default function NotFound() {
  return <Redirect href="/" />;
}
