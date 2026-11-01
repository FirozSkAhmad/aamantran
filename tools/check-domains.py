"""Checks whether .in names are free, straight from the .in registry.

The registry answers lookups through RDAP (the modern WHOIS): a record means the name
is taken, and "not found" means nobody has registered it. A registrar's search still
has the last word: a few names are reserved or sold as premium even though nobody
holds them.

    python tools/check-domains.py                  the shortlist below
    python tools/check-domains.py nyota.in foo.in  any names you like
    python tools/check-domains.py --ideas          about 70 brand ideas, and which are free

Only the Python standard library is used, so it runs anywhere Python does.
"""
import json
import sys
import time
import urllib.error
import urllib.request

SHORTLIST = [
    # keep the name Aamantran
    'aamantran.in', 'amantran.in', 'aamantran.co.in', 'getaamantran.in',
    'myaamantran.in', 'aamantran3d.in', 'aamantraninvites.in',
    # short Indian words for an invitation, in case of a new name
    'nyota.in', 'nyotaa.in', 'nevta.in', 'padharo.in', 'padhariye.in', 'kankotri.in',
    'nimantran.in', 'aamantrit.in', 'bulawa.in', 'aamantra.in', 'amantra.in',
    'shubhpatrika.in', 'lagnapatrika.in', 'inviteroom.in',
]

# Brand ideas: an Indian word for a blessed occasion, joined to a plain English word for
# what we sell. Each one works as a name ("Your Shubhcard is ready"), is easy to spell
# after hearing it once, is understood across India, and reads well after a couple's
# names in a guest's link (ishita-weds-kabir.shubhcard.in).
ROOTS = ['shubh', 'mangal', 'utsav', 'shagun', 'nyota', 'swagat', 'aamantran']
WORDS = ['card', 'cards', 'invite', 'invites', 'page', 'patra', 'lekha', 'letter', 'story', 'film']


def ideas():
    return ['%s%s.in' % (r, w) for r in ROOTS for w in WORDS]


FALLBACK = 'https://rdap.registry.in/'


def rdap_base():
    """Where the .in registry answers, as listed by IANA (with a known fallback)."""
    try:
        with urllib.request.urlopen('https://data.iana.org/rdap/dns.json', timeout=20) as r:
            for tlds, urls in json.load(r)['services']:
                if 'in' in tlds:
                    return urls[0] if urls[0].endswith('/') else urls[0] + '/'
    except Exception:
        pass
    return FALLBACK


def look_up(base, name, tries=5):
    req = urllib.request.Request(base + 'domain/' + name, headers={'Accept': 'application/rdap+json'})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            data = json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return 'FREE', ''
        # 429: asked too often. The registry wants a pause, so wait longer each time.
        if e.code == 429 and tries > 1:
            time.sleep(int(e.headers.get('Retry-After') or 0) or 2 ** (6 - tries) * 2)
            return look_up(base, name, tries - 1)
        return 'UNKNOWN', 'the registry answered %s' % e.code
    except Exception as e:  # no answer at all
        return 'UNKNOWN', str(e)[:60]
    dates = {ev.get('eventAction'): ev.get('eventDate', '')[:10] for ev in data.get('events', [])}
    note = 'since %s, expires %s' % (dates.get('registration', '?'), dates.get('expiration', '?'))
    # A name past its expiry date isn't free yet: it waits through a grace period
    # ("auto renew period"), then "redemption period", then "pending delete", and only
    # then can anyone register it. The registry's status says which stage it is in.
    status = [x for x in data.get('status', []) if x not in ('active', 'client transfer prohibited', 'server transfer prohibited')]
    if status:
        note += '  [%s]' % ', '.join(status)
    return 'TAKEN', note


def main():
    args = [a.lower() for a in sys.argv[1:]]
    names = ideas() if args == ['--ideas'] else args or SHORTLIST
    base = rdap_base()
    print('Asking the .in registry at %s\n' % base)
    free = []
    unknown = 0
    for name in names:
        state, note = look_up(base, name)
        if state == 'FREE':
            free.append(name)
        unknown += state == 'UNKNOWN'
        print('%-24s %-8s %s' % (name, state, note))
        time.sleep(0.8)  # gentle on the registry, which limits how often it is asked
    # the shortest free names first: short names are easier to say, type and remember
    free.sort(key=lambda n: (len(n), n))
    print('\nFree (%d): %s' % (len(free), ', '.join(free) if free else 'none of these'))
    if unknown:
        print('%d name(s) got no answer: check your internet connection and run it again.' % unknown)
    print('Confirm the price (first year and renewal) in a registrar search before buying.')


if __name__ == '__main__':
    main()
