import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [sveltekit()],
  server: process.env.TXLAB_HOSTED==='1' ? {proxy:{
    '^/backtester/run[?]mode=(picker|form|fill|trade|pool)(&|$)':{
      target:'https://txlab.co',changeOrigin:true,
      rewrite:path=>'/solana/trading'+path,
      configure(proxy){proxy.on('proxyReq',req=>{
        req.removeHeader('cookie');
        req.removeHeader('authorization');
        req.setHeader('origin','https://txlab.co');
      })}
    }
  }} : undefined });
