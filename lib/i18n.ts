import 'server-only';
import { cookies } from 'next/headers';

export type Lang = 'en' | 'ur';

const en = {
  home: 'Home', doctors: 'Doctors', nursing: 'Home nursing', labs: 'Lab tests', bookings: 'My bookings', join: 'For providers', help: 'Help',
  login: 'Log in', logout: 'Log out', account: 'Account', admin: 'Admin', switchLang: 'اردو', appointments: 'My appointments', whatsapp: 'Chat on WhatsApp',
  heroTitle: 'Doctors, nursing and lab tests at your door in Islamabad',
  heroLead: 'Book a verified doctor at the clinic, at home or by phone. Arrange a nurse or a home blood test. You see the full fee before you confirm.',
  bookNow: 'Book now', findDoctor: 'Find a doctor',
  sDoctor: 'Doctor consultation', sNursing: 'Home nursing', sLab: 'Home sample collection',
  how: 'How booking works',
  emergency: 'Not for emergencies. If someone has chest pain, trouble breathing, heavy bleeding or has collapsed, call Rescue 1122 or Edhi 115 now, or go to the nearest emergency department.'
};
type Dict = typeof en;

const ur: Dict = {
  home: 'ہوم', doctors: 'ڈاکٹر', nursing: 'گھر پر نرسنگ', labs: 'لیب ٹیسٹ', bookings: 'میری بکنگز', join: 'فراہم کنندگان', help: 'مدد',
  login: 'لاگ اِن', logout: 'لاگ آؤٹ', account: 'اکاؤنٹ', admin: 'ایڈمن', switchLang: 'English', appointments: 'میری اپائنٹمنٹس', whatsapp: 'واٹس ایپ پر بات کریں',
  heroTitle: 'اسلام آباد میں ڈاکٹر، نرسنگ اور لیب ٹیسٹ آپ کی دہلیز پر',
  heroLead: 'تصدیق شدہ ڈاکٹر سے کلینک، گھر یا فون پر مشورہ بک کریں۔ نرس یا گھر پر خون کا ٹیسٹ منگوائیں۔ تصدیق سے پہلے مکمل فیس دیکھیں۔',
  bookNow: 'ابھی بک کریں', findDoctor: 'ڈاکٹر تلاش کریں',
  sDoctor: 'ڈاکٹر سے مشورہ', sNursing: 'گھر پر نرسنگ', sLab: 'گھر سے سیمپل',
  how: 'بکنگ کیسے کام کرتی ہے',
  emergency: 'یہ ایمرجنسی سروس نہیں ہے۔ سینے میں درد، سانس لینے میں دشواری، شدید خون بہنے یا بے ہوشی کی صورت میں فوراً ریسکیو 1122 یا ایدھی 115 پر کال کریں، یا قریبی ایمرجنسی میں جائیں۔'
};

export async function getLang(): Promise<Lang> {
  return (await cookies()).get('lang')?.value === 'ur' ? 'ur' : 'en';
}
export async function getDict(): Promise<Dict> {
  return (await getLang()) === 'ur' ? ur : en;
}
