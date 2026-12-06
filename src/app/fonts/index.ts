
import { Poppins, Noto_Nastaliq_Urdu } from "next/font/google";

export const poppins  = Poppins({
    subsets: ["latin"],
    weight: ['400', '700'],
})

export const notoNastaliqUrdu = Noto_Nastaliq_Urdu({
    subsets: ["arabic"],
    weight: '400',
    display: 'swap',
    variable: '--font-urdu',
})