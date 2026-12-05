import { defineConfig } from 'vite';
export default defineConfig({build:{outDir:'../assets/game',emptyOutDir:true,lib:{entry:'src/embed.ts',name:'TuekEngine',formats:['iife'],fileName:()=> 'engine.js'}}});
