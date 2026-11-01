"""Checks whether .in names are free, straight from the .in registry.

The registry answers lookups through RDAP (the modern WHOIS): a record means the name
is taken, and "not found" means nobody has registered it. A registrar's search still
has the last word: a few names are reserved or sold as premium even though nobody
holds them.

    python tools/check-domains.py                  the shortlist below
    python tools/check-domains.py nyota.in foo.in  any names you like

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


def look_up(base, name):
    req = urllib.request.Request(base + 'domain/' + name, headers={'Accept': 'application/rdap+json'})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            data = json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return 'FREE', ''
        return 'UNKNOWN', 'the registry answered %s' % e.code
    except Exception as e:  # no answer at all
        return 'UNKNOWN', str(e)[:60]
    dates = {ev.get('eventAction'): ev.get('eventDate', '')[:10] for ev in data.get('events', [])}
    return 'TAKEN', 'since %s, expires %s' % (dates.get('registration', '?'), dates.get('expiration', '?'))


def main():
    names = [a.lower() for a in sys.argv[1:]] or SHORTLIST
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
        time.sleep(0.4)  # gentle on the registry
    print('\nFree: %s' % (', '.join(free) if free else 'none of these'))
    if unknown:
        print('%d name(s) got no answer: check your internet connection and run it again.' % unknown)
    print('Confirm the price (first year and renewal) in a registrar search before buying.')


if __name__ == '__main__':
    main()
