import { useState } from 'react';
import { ExternalLink, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useApp } from '../context/AppContext';
import { db, generateDocId, handleFirestoreError } from '../lib/firebase';
import { isSupabaseConfigured, saveEnquiryToSupabase } from '../lib/supabase';
import { buildGoogleMapsDirectionsUrl } from '../lib/mapsConfig';
import { BUSINESS_INFO } from '../lib/seedData';
import { buildWhatsAppOrderUrl } from '../lib/whatsapp';
import { GoogleMapsView } from './GoogleMapsView';
import { OperationType } from '../types';

export function ContactView() {
  const { storeSettings, notify } = useApp();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !message.trim()) return;
    setSending(true);
    const id = generateDocId('enq');
    try {
      await setDoc(doc(db, 'enquiries', id), {
        name: name.trim().slice(0, 120),
        phone: phone.trim().slice(0, 20),
        email: email.trim().slice(0, 160),
        message: message.trim().slice(0, 1200),
        status: 'new',
        createdAt: serverTimestamp(),
      });
      if (isSupabaseConfigured) {
        const sbRes = await saveEnquiryToSupabase({ name, phone, email, message });
        if (!sbRes.ok) console.warn('Supabase enquiry sync warning:', sbRes.error);
      }
      setName('');
      setPhone('');
      setEmail('');
      setMessage('');
      notify('Thank you! Your enquiry has been sent to Sweetpot Products.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `enquiries/${id}`);
      notify('Could not send enquiry. Please reach us on WhatsApp or phone.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-14">
      <div className="mb-10">
        <p className="text-xs tracking-[0.2em] uppercase text-[#D4AF37] mb-2">Get In Touch</p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-white">
          Contact {BUSINESS_INFO.name}
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 mb-14">
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[#171717] border border-white/10 p-6 space-y-5 text-sm">
            <div className="flex gap-3">
              <MapPin className="w-5 h-5 text-[#D4AF37] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-white">Address</p>
                <p className="text-white/70 mt-0.5 leading-relaxed">
                  {BUSINESS_INFO.addressLine1}<br />
                  {BUSINESS_INFO.addressLine2}
                </p>
                <a
                  href={buildGoogleMapsDirectionsUrl(BUSINESS_INFO.fullAddress)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-[#D4AF37] hover:underline mt-2"
                >
                  <span>Open Directions</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            <div className="flex gap-3">
              <Phone className="w-5 h-5 text-[#D4AF37] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-white">Phone</p>
                <div className="flex flex-col gap-0.5 text-white/75 tabular-nums mt-0.5">
                  {BUSINESS_INFO.phones.map((p) => (
                    <a key={p} href={`tel:${p}`} className="hover:text-[#D4AF37]">{p}</a>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <Mail className="w-5 h-5 text-[#D4AF37] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-white">Email</p>
                <a href={`mailto:${BUSINESS_INFO.email}`} className="text-white/75 hover:text-[#D4AF37]">
                  {BUSINESS_INFO.email}
                </a>
              </div>
            </div>

            <div className="pt-4 border-t border-white/10">
              <p className="text-xs text-white/50 mb-1">Business Hours (Managed by Admin)</p>
              <p className="text-sm text-white/85">{storeSettings.businessHours}</p>
            </div>

            <a
              href={buildWhatsAppOrderUrl({ whatsappNumber: storeSettings.whatsappNumber })}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 py-3 bg-[#285C36] text-white text-sm font-medium hover:bg-[#327343]"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Chat / Order on WhatsApp</span>
            </a>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="lg:col-span-7 bg-[#171717] border border-white/10 p-6 sm:p-8 space-y-4">
          <h2 className="font-display text-2xl font-semibold text-white mb-2">Send an Enquiry</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-white/60 mb-1.5">Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-white/60 mb-1.5">Mobile Number</label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-white/60 mb-1.5">Email (optional)</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-white/60 mb-1.5">Message</label>
            <textarea
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Ask about bulk 20L water orders, Agumbe honey batches, or weekly microgreens availability..."
              className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="px-7 py-3 bg-[#D4AF37] text-[#101010] text-sm font-semibold hover:bg-[#e2c155] cursor-pointer"
          >
            {sending ? 'Sending...' : 'Send Message'}
          </button>
        </form>
      </div>

      <GoogleMapsView heightClass="h-[420px]" />
    </div>
  );
}
