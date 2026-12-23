// Every link to the login page loads it in full instead of using next/link. With a cookie
// whose account is gone, /login redirects to a page that redirects back to
// /login?session=expired; next/link answers that from its preloaded copy of the first
// redirect and leaves a blank page.
export default function LoginLink({ href = '/login', ...props }) {
  return <a href={href} {...props} />;
}
