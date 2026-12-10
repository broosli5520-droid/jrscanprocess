import { Link } from 'react-router-dom';
import { useSeo } from '../lib/hooks';
export default function NotFound() {
  useSeo('Page not found — JR Scan Process');
  return <section className="nf dark"><div className="wrap"><p className="label label-dark">Error 404 · page out of register</p><h1 className="t-hero">This page didn’t print.</h1>
    <p className="lead">The link may be old or mistyped.</p><div className="hero-cta"><Link className="btn light" to="/">Back to home</Link><Link className="btn ghost" to="/services">Our services</Link></div></div></section>;
}
