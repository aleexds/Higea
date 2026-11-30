import { useState } from 'react';
import ScrollProgressBar from '../components/ScrollProgressBar';
import Navbar from '../components/Navbar';
import HeroPortal3D from '../components/HeroPortal3D';
import LandingIntro from '../components/LandingIntro';
import ClinicPartnersMarquee from '../components/ClinicPartnersMarquee';
import ProblemSolutionSection from '../components/ProblemSolutionSection';
import ImpactMetricsBand from '../components/ImpactMetricsBand';
import SpeechAndAutomationsSection from '../components/SpeechAndAutomationsSection';
import HorizontalModulesTrack from '../components/HorizontalModulesTrack';
import ClinicalFlowSection from '../components/ClinicalFlowSection';
import NetworkGlobe3D from '../components/NetworkGlobe3D';
import ClinicImpactSimulator from '../components/ClinicImpactSimulator';
import TestimonialsAndPlans from '../components/TestimonialsAndPlans';
import FaqSection from '../components/FaqSection';
import GovernanceCta from '../components/GovernanceCta';
import Footer from '../components/Footer';

/**
 * Landing page comercial de Higea diseñada desde la perspectiva del comprador
 * (dueños de clínicas, directores médicos y centros de diagnóstico).
 */
export default function LandingPage() {
  const [introComplete, setIntroComplete] = useState(false);

  return (
    <div style={{ minHeight: '100dvh', backgroundColor: '#F8FAFC', overflowX: 'clip' }}>
      <HeroPortal3D onComplete={() => setIntroComplete(true)} />
      <ScrollProgressBar visible={introComplete} />
      <Navbar visible={introComplete} />
      <main
        style={{
          transform: introComplete ? 'translate3d(0, 0, 0)' : 'translate3d(0, 10vh, 0)',
          transition: 'transform 1550ms cubic-bezier(0.65, 0, 0.25, 1)',
        }}
      >
        <LandingIntro />
        <ClinicPartnersMarquee />
        <ProblemSolutionSection />
        <ImpactMetricsBand />
        <SpeechAndAutomationsSection />
        <HorizontalModulesTrack />
        <ClinicalFlowSection />
        <NetworkGlobe3D />
        <ClinicImpactSimulator />
        <TestimonialsAndPlans />
        <FaqSection />
        <GovernanceCta />
      </main>
      <Footer />
    </div>
  );
}
