import { cldImage } from '@/lib/cloudinary';
import { webAddress } from '@/lib/webAddress';
import { getCurrentUser, redirectToLogin } from '@/lib/auth';
import { getAllNGOPartners } from '@/app/actions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import PageHeader, { PAGE_WIDTH } from '@/components/PageHeader';
export default async function NGOPartnersPage() {
  const user = await getCurrentUser();

  if (!user) await redirectToLogin();

  const { partners = [] } = await getAllNGOPartners();

  return (
    <div className={PAGE_WIDTH}>
      <PageHeader
        title="Our NGO Partners"
        description="Kindera collaborates with these remarkable organizations to create meaningful impact in communities across India."
      />

      {partners.length === 0 ? (
        <div className="text-center py-20 text-gray-500">
          <p className="text-lg">No NGO partners have been added yet.</p>
        </div>
      ) : (
        <div className="grid gap-6">
          {partners.map((ngo) => (
            <Card key={ngo._id} className="hover:shadow-lg transition-shadow overflow-hidden">
              <div className="bg-brand-tint p-6 flex flex-col md:flex-row items-center md:items-start gap-6 border-b">
                {ngo.logoUrl && (
                  <div className="w-24 h-24 shrink-0 rounded-xl overflow-hidden bg-white shadow-sm flex items-center justify-center p-2">
                    <img src={cldImage(ngo.logoUrl, 240)} loading="lazy" decoding="async" alt={`${ngo.name} logo`} className="w-full h-full object-contain" />
                  </div>
                )}
                <div className="flex-1 text-center md:text-left">
                  <h2 className="text-2xl font-bold text-brand mb-2">{ngo.name}</h2>
                  {ngo.registeredOffice && (
                    <p className="text-brand-accent font-medium">
                      📍 Registered Office: {ngo.registeredOffice}
                    </p>
                  )}
                  {!ngo.registeredOffice && ngo.location && (
                    <p className="text-brand-accent font-medium">
                      📍 Location: {ngo.location}
                    </p>
                  )}
                </div>
              </div>
              <CardContent className="pt-6">
                <p className="text-gray-700 mb-4 leading-relaxed whitespace-pre-wrap">{ngo.description}</p>

                {ngo.programs && ngo.programs.length > 0 && (
                  <div className="mb-4">
                    <h3 className="font-semibold text-gray-900 mb-2">Programs:</h3>
                    <ul className="space-y-2">
                      {ngo.programs.map((program, idx) => (
                        <li key={idx} className="flex items-start">
                          <span className="text-brand-accent mr-2" aria-hidden="true">•</span>
                          <span className="text-gray-700">{program}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {ngo.focusAreas && (
                  <div className="mb-4">
                    <h3 className="font-semibold text-gray-900 mb-2">Focus Areas:</h3>
                    <p className="text-gray-700">{ngo.focusAreas}</p>
                  </div>
                )}

                {ngo.impact && (
                  <div className="bg-green-50 p-4 rounded-lg border border-green-200">
                    <h3 className="font-semibold text-green-900 mb-2">🌟 Impact:</h3>
                    <p className="text-green-800">{ngo.impact}</p>
                  </div>
                )}

                {ngo.website && (
                  <a
                    href={webAddress(ngo.website)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-brand-accent hover:underline underline-offset-4 text-sm mt-4 block"
                  >
                    {ngo.website}
                  </a>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="mt-12 p-6 bg-brand-tint rounded-2xl border border-brand/10">
        <h2 className="text-xl font-bold text-brand mb-3">Want to Volunteer?</h2>
        <p className="text-ink-secondary mb-4">
          These NGO partners regularly organize volunteering events. Check out the Events page to find upcoming
          opportunities to make a difference in your community!
        </p>
        <a
          href="/events"
          className="inline-block bg-brand text-white px-6 py-3 rounded-lg font-semibold shadow-sm hover:bg-brand-strong transition-colors"
        >
          View Upcoming Events
        </a>
      </div>
    </div>
  );
}
