import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.genag.studio',
  appName: 'GENAG Studio',
  webDir: 'dist',
  bundledWebRuntime: false,
  android: {
    backgroundColor: '#09070d',
  },
}

export default config
