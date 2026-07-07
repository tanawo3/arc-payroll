"use client";

import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WagmiProvider } from 'wagmi';
import { DynamicContextProvider } from '@dynamic-labs/sdk-react-core';
import { EthereumWalletConnectors } from '@dynamic-labs/ethereum';
import { DynamicWagmiConnector } from '@dynamic-labs/wagmi-connector';
import { config } from '../wagmi';

const queryClient = new QueryClient();

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <DynamicContextProvider
      settings={{
        environmentId: '2762a57b-faa4-41ce-9f16-abff9300e2c9',
        walletConnectors: [EthereumWalletConnectors],
        overrides: {
          evmNetworks: [
            {
              blockExplorerUrls: ['https://testnet.arcscan.app'],
              chainId: 5042002,
              chainName: 'Arc Testnet',
              iconUrls: [],
              name: 'Arc Testnet',
              nativeCurrency: { decimals: 18, name: 'USDC', symbol: 'USDC', iconUrl: '' },
              networkId: 5042002,
              rpcUrls: ['https://rpc.testnet.arc.network'],
              vanityName: 'Arc Testnet',
            },
          ],
        },
        cssOverrides: `
          .dynamic-widget-inline-controls {
            background: transparent !important;
          }
          .dynamic-widget-modal {
            background: #000000 !important;
            border: 1px solid rgba(255,255,255,0.1) !important;
            border-radius: 24px !important;
            box-shadow: 0 0 0 1px rgba(255,255,255,0.05), 0 20px 60px rgba(0,0,0,0.9) !important;
          }
          .dynamic-widget-modal * {
            font-family: inherit !important;
          }
        `,
      }}
      theme="dark"
    >
      <WagmiProvider config={config}>
        <QueryClientProvider client={queryClient}>
          <DynamicWagmiConnector>
            {children}
          </DynamicWagmiConnector>
        </QueryClientProvider>
      </WagmiProvider>
    </DynamicContextProvider>
  );
}
