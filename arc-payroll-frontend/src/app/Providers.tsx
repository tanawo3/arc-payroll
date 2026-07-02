"use client";

import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WagmiProvider } from 'wagmi';
import { RainbowKitProvider, darkTheme } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import { config } from '../wagmi';

const queryClient = new QueryClient();

const customTheme = darkTheme({
  accentColor: '#1e293b',
  accentColorForeground: '#94a3b8',
  borderRadius: 'large',
});

// Deep customization to match Stealth Dark Mode
customTheme.colors.connectButtonBackground = '#0f172a';
customTheme.colors.connectButtonInnerBackground = '#020617';
customTheme.colors.connectButtonText = '#64748b';
customTheme.colors.modalBackground = '#0f172a';
customTheme.colors.modalBorder = '#1e293b';
customTheme.colors.profileAction = '#0f172a';
customTheme.colors.profileActionHover = '#1e293b';
customTheme.colors.profileForeground = '#020617';
customTheme.colors.closeButtonBackground = '#1e293b';
customTheme.radii.connectButton = '9999px';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider theme={customTheme}>
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
