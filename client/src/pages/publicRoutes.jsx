// Drop this fragment inside the <Routes> of your existing App.jsx.
// It adds the public site under its own layout and leaves every private route untouched.
import { Route } from 'react-router-dom';
import PublicLayout from '../components/fpsite/PublicLayout';
import Home from './fpsite/Home';
import Features from './fpsite/Features';
import HowItWorks from './fpsite/HowItWorks';
import About from './fpsite/About';
import Faq from './fpsite/Faq';
import Contact from './fpsite/Contact';
import { Privacy, Terms, Security } from './fpsite/Legal';

export const publicRoutes = (
  <Route element={<PublicLayout />}>
    <Route path="/" element={<Home />} />
    <Route path="/features" element={<Features />} />
    <Route path="/how-it-works" element={<HowItWorks />} />
    <Route path="/about" element={<About />} />
    <Route path="/faq" element={<Faq />} />
    <Route path="/contact" element={<Contact />} />
    <Route path="/privacy" element={<Privacy />} />
    <Route path="/terms" element={<Terms />} />
    <Route path="/security-info" element={<Security />} />
  </Route>
);

// Put this LAST in <Routes>, after every private route, so unknown URLs show the 404 page.
export { default as PublicNotFound } from './fpsite/NotFound';
export { default as PublicLayout } from '../components/fpsite/PublicLayout';
