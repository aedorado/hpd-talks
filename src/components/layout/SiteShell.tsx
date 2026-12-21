'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { ResourcesModal } from '@/components/modals/ResourcesModal';
import { useTheme } from '@/hooks/useTheme';
import { useSadhana } from '@/hooks/useSadhana';

interface SiteShellProps {
  totalLectures: number;
  totalShorts: number;
  children: React.ReactNode;
}

/**
 * Shared site chrome (header, main container, footer) for pages other than the home page.
 * Backup and "Surprise me" live in the home page, so those actions navigate there.
 */
export const SiteShell: React.FC<SiteShellProps> = ({ totalLectures, totalShorts, children }) => {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { heardSet } = useSadhana();
  const [isResourcesOpen, setIsResourcesOpen] = useState(false);
  const goHome = () => router.push('/');

  return (
    <>
      <Header
        heardCount={heardSet.size}
        totalLectures={totalLectures}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenResources={() => setIsResourcesOpen(true)}
        onOpenBackup={goHome}
        onSurpriseMe={goHome}
      />

      <main className="main-container">{children}</main>

      <Footer
        totalLectures={totalLectures}
        totalShorts={totalShorts}
        onOpenResources={() => setIsResourcesOpen(true)}
        onOpenBackup={goHome}
      />

      <ResourcesModal
        isOpen={isResourcesOpen}
        onClose={() => setIsResourcesOpen(false)}
        onFilterUpadeshamrita={goHome}
      />
    </>
  );
};
