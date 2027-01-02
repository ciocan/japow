import { Link } from '@tanstack/react-router'
import { shortcut } from '../engine/menu'
import { PLACES, type Place } from '../resorts'
import { FOX_RESORTS } from '../engine/stats'
import { LINES } from '../engine/fox-index'
import { BIG } from './big-button'
import { Away, Back, LINK, PAGE } from './links'
import { useVisit } from './use-visit'

function Card({ place: { name, where, about, facts, picture, shows, to }, number }: { place: Place; number: number }) {
  const id = name.toLowerCase().replaceAll(' ', '-'),
    look = (
      <img src={picture} alt={shows} width={1280} height={720} className="block aspect-video w-full object-cover" />
    )
  return (
    <article
      aria-labelledby={id}
      className="relative flex flex-col rounded-[22px] bg-white shadow-[0_6px_0_rgb(15_34_80/.14),0_16px_34px_rgb(15_34_80/.16)] before:snowcap before:absolute before:-inset-x-1 before:-top-[15px] before:z-1 before:h-[34px]"
    >
      <div className="overflow-hidden rounded-t-[22px]">
        {to ? (
          // The button below goes to the same place, so the keyboard only stops there.
          <Link to={to} tabIndex={-1} aria-hidden="true">
            {look}
          </Link>
        ) : (
          look
        )}
      </div>
      <div className="flex grow flex-col px-5 pt-5 pb-7 sm:px-7">
        <h2 id={id} className="font-pop text-[30px] leading-tight font-normal">
          {name}
        </h2>
        <p className="text-[16px] text-shu-deep">{where}</p>
        <p className="mt-3">{about}</p>
        <dl className="mt-5 mb-9 grid grid-cols-2 gap-x-6 border-t-2 border-ai/15">
          {facts.map(([what, number]) => (
            <div key={what} className="flex items-baseline justify-between gap-2 border-b-2 border-ai/15 py-2">
              <dt className="text-[15px]">{what}</dt>
              <dd className="font-pop text-[17px] whitespace-nowrap">{number}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-auto flex flex-wrap items-center justify-center gap-5">
          {to ? (
            <>
              <Link id={`ride-${id}`} to={to} {...shortcut(String(number))} className={`${BIG} inline-block`}>
                Ride {name}
              </Link>
              <a
                id={FOX_RESORTS[number - 1]}
                {...shortcut(number === 1 ? 'X' : 'F')}
                href={to + '?fox'}
                className="focus-ring relative inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-yuzu px-4 font-pop text-[17px] text-ai shadow-[0_4px_0_#b5551e]"
              >
                {LINES.filter((l) => '/' + l.resort === to).length} fox runs
              </a>
            </>
          ) : (
            <span className="inline-block rounded-[22px] border-3 border-dashed border-ai/35 px-9 py-4 font-pop text-[21px] leading-none text-ai/75">
              Coming soon
            </span>
          )}
        </div>
      </div>
    </article>
  )
}

/** The real mountains there are to ride, and the ones on their way. */
export function Resorts() {
  useVisit('resorts')
  return (
    <main id="resorts" className={PAGE}>
      <div className="mx-auto max-w-[1020px]">
        <Back />
        <header className="mt-6 max-w-[620px]">
          <h1 className="font-pop text-[clamp(38px,11vw,64px)] leading-[1.05] font-normal text-white ink-[.18em]">
            Real resorts
          </h1>
          <p className="mt-5 text-[19px] leading-normal">
            Ride anywhere on two real mountains, or follow a fox through the trees. Stay on its tracks, carve and land
            tricks to score.
          </p>
        </header>
        <div className="mt-14 grid items-stretch gap-x-9 gap-y-16 md:grid-cols-2">
          {PLACES.map((p, index) => (
            <Card number={index + 1} key={p.name} place={p} />
          ))}
        </div>
        <section aria-labelledby="maps" className="mt-16 max-w-[620px] text-[15px]">
          <h2 id="maps" className="mb-2 font-pop text-[20px] leading-tight font-normal">
            Where the maps come from
          </h2>
          <p>
            Heights are from the{' '}
            <Away to="https://maps.gsi.go.jp/development/ichiran.html" className={LINK}>
              Geospatial Information Authority of Japan
            </Away>
            . Lifts, runs, roads and houses are ©{' '}
            <Away to="https://www.openstreetmap.org/copyright" className={LINK}>
              OpenStreetMap contributors
            </Away>
            . Trees follow the{' '}
            <Away to="https://registry.opendata.aws/dataforgood-fb-forestsv2/" className={LINK}>
              canopy height map
            </Away>{' '}
            by Meta and the World Resources Institute, under CC BY 4.0, and the{' '}
            <Away to="https://www.biodic.go.jp/copyright/terms_of_service.html" className={LINK}>
              vegetation map
            </Away>{' '}
            of the Biodiversity Center of Japan. All of it is changed to fit the game.
          </p>
          <p className="mt-3">Japow is not made by the resorts, and they have not approved it.</p>
        </section>
      </div>
    </main>
  )
}
