"use client";

import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WagmiProvider } from 'wagmi';
import { RainbowKitProvider, darkTheme, AvatarComponent } from '@rainbow-me/rainbowkit';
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

const CustomAvatar: AvatarComponent = ({ size }) => {
  return (
    <div
      style={{
        backgroundColor: '#020617',
        borderRadius: 999,
        height: size,
        width: size,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: '1px solid #1e293b'
      }}
    >
      <svg width={size / 2} height={size / 2} viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
        <circle cx="12" cy="7" r="4"></circle>
      </svg>
    </div>
  );
};

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider theme={customTheme} avatar={CustomAvatar}>
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
