/**
 * CineCode Studio — Configuration & Presets
 */
window.CINECODE_CONFIG = {
  DEFAULT_GOOGLE_CLIENT_ID: '98170421222-h577kkieebm9es3l1hq4i5fbaiebtrrp.apps.googleusercontent.com',

  STORAGE_KEYS: {
    USER: 'cinecode_google_user',
    PROJECTS: 'cinecode_projects_v1',
    SETTINGS: 'cinecode_settings_v1',
    ACTIVE_PROJECT_ID: 'cinecode_active_project_id'
  },

  RATIO_OPTIONS: {
    '9:16': {
      label: 'Short Vertical (9:16)',
      subtitle: 'Reels / Shorts / TikTok • > 1 Menit',
      durations: [
        { sec: 65, label: '1:05 (65 dtk)' },
        { sec: 75, label: '1:15 (75 dtk)' },
        { sec: 90, label: '1:30 (90 dtk)' }
      ]
    },
    '16:9': {
      label: 'Long Widescreen (16:9)',
      subtitle: 'YouTube / Edukasi • 3–5 Menit',
      durations: [
        { sec: 180, label: '3:00 (3 mnt)' },
        { sec: 240, label: '4:00 (4 mnt)' },
        { sec: 300, label: '5:00 (5 mnt)' }
      ]
    }
  },

  STYLE_PRESETS: [
    {
      key: 'roblox',
      name: 'Gaya Roblox',
      shortDesc: 'Blocky 3D-isometric & stud bricks',
      thumb: 'assets/images/style-roblox.svg',
      prompt: 'Gaya Roblox blocky 3D-isometric, karakter kotak ekspresif dengan stud bricks warna cerah dan kamera dinamis.'
    },
    {
      key: 'flat-cartoon',
      name: 'Kartun Flat',
      shortDesc: 'Vektor 2D ceria & squash-stretch',
      thumb: 'assets/images/style-cartoon.svg',
      prompt: 'Kartun flat vektor 2D modern, warna cerah playful, bentuk geometris halus, animasi memantul lembut.'
    },
    {
      key: 'wayang-kulit',
      name: 'Wayang Kulit',
      shortDesc: 'Siluet klasik, gunungan & cahaya blencong',
      thumb: 'assets/images/style-wayang.svg',
      prompt: 'Gaya wayang kulit tradisional Jawa dengan siluet gunungan ukiran emas, layar kelir hangat, dan bayangan lampu blencong.'
    },
    {
      key: 'cut-paper',
      name: 'Art Cut Paper',
      shortDesc: 'Papercraft berlapis & bayangan kedalaman',
      thumb: 'assets/images/style-cutpaper.svg',
      prompt: 'Art cut paper bertumpuk seperti diorama kertas guntingan, bayangan kedalaman berlapis, dan gerakan paralaks halus.'
    }
  ],

  SAMPLE_IDEAS: [
    {
      label: 'Sejarah Kopi Nusantara',
      title: 'Jejak Kopi Nusantara ke Dunia',
      theme: 'Perjalanan biji kopi dari pegunungan Gayo, Toraja, hingga Jawa. Bagaimana proses sangrai tradisional bertemu teknik modern. Kenapa aroma kopi Indonesia begitu dicintai penikmat global.',
      styleKey: 'wayang-kulit',
      ratio: '9:16',
      durationSec: 75
    },
    {
      label: 'Cara Kerja AI (Roblox)',
      title: 'Cara Kerja AI Dijelaskan Ala Roblox',
      theme: 'Bayangkan otak AI seperti kota blok raksasa yang menyusun pola data. Setiap blok informasi saling terhubung untuk menjawab pertanyaan manusia. Mulai dari teks, gambar, sampai motion graphics otomatis.',
      styleKey: 'roblox',
      ratio: '9:16',
      durationSec: 65
    },
    {
      label: 'Ekonomi Sirkular (3 Mnt)',
      title: 'Masa Depan Kota Hijau & Ekonomi Sirkular',
      theme: 'Mengapa sampah kota bisa berubah menjadi energi bersih dan bahan bangunan baru. Kita telusuri desain kota modern, daur ulang cerdas, transportasi listrik, dan peran komunitas lokal dalam menjaga bumi tetap sejuk.',
      styleKey: 'cut-paper',
      ratio: '16:9',
      durationSec: 180
    }
  ]
};
