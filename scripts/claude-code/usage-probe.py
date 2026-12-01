"""Read this seat's Claude Max meter through the path Claude Code's own /usage uses.

GET https://api.anthropic.com/api/oauth/usage with the OAuth token Claude Code keeps in
~/.claude/.credentials.json and the anthropic-beta: oauth-2025-04-20 header, then
/api/oauth/profile for the pool principal. Output is an ALLOWLIST: per window, utilization
and resets_at; the limits array's kind, percent, severity, resets_at, is_active and the
scoped model's display name; whether extra usage is enabled or capped; and from the profile
only the organization uuid, type, rate-limit tier, subscription status and creation date.
Nothing else in either response is printed, error bodies are never printed (status and a
short code only), and the token never leaves the process. Read-only, no inference, no spend.
Measured 2026-09-06 against claude.exe 2.1.257 (fetchUtilization). Doctrine:
knowledge/claude-tooling/cli/claude-code-usage-meter-is-readable-via-api-oauth-usage-with-the-cli-token.md
"""
import datetime
import io
import json
import os
import sys
import urllib.error
import urllib.request

BASE = 'https://api.anthropic.com'
WINDOWS = ('five_hour', 'seven_day', 'seven_day_opus', 'seven_day_sonnet')
LIMIT_KEYS = ('kind', 'group', 'percent', 'severity', 'resets_at', 'is_active')
ORG_KEYS = ('uuid', 'organization_type', 'rate_limit_tier', 'subscription_status', 'subscription_created_at')


def token():
    path = os.path.expanduser('~/.claude/.credentials.json')
    with io.open(path, encoding='utf-8') as handle:
        return json.load(handle)['claudeAiOauth']['accessToken']


def get(path, bearer):
    headers = {
        'Authorization': 'Bearer ' + bearer,
        'anthropic-beta': 'oauth-2025-04-20',
        'Accept': 'application/json',
        'User-Agent': 'opus-usage-probe/1 (read-only)',
    }
    request = urllib.request.Request(BASE + path, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            return response.status, json.loads(response.read().decode('utf-8'))
    except urllib.error.HTTPError as error:
        return error.code, None
    except (urllib.error.URLError, OSError):
        return 0, None


def pick(record, keys):
    return {key: record.get(key) for key in keys if isinstance(record, dict)}


def usage_view(body):
    view = {'windows': {}, 'limits': [], 'extra_usage': {}}
    for name in WINDOWS:
        window = body.get(name)
        if isinstance(window, dict):
            view['windows'][name] = {'utilization': window.get('utilization'), 'resets_at': window.get('resets_at'), 'sense': 'used'}
    for limit in body.get('limits') or []:
        if not isinstance(limit, dict):
            continue
        row = pick(limit, LIMIT_KEYS)
        scope = limit.get('scope') or {}
        model = scope.get('model') or {} if isinstance(scope, dict) else {}
        if isinstance(model, dict) and model.get('display_name'):
            row['scope_model'] = model['display_name']
        view['limits'].append(row)
    extra = body.get('extra_usage')
    if isinstance(extra, dict):
        view['extra_usage'] = pick(extra, ('is_enabled', 'spend_limit_reached'))
    return view


def profile_view(body):
    organization = body.get('organization') if isinstance(body, dict) else None
    return {'organization': pick(organization, ORG_KEYS)} if isinstance(organization, dict) else {}


def main():
    observed_at = datetime.datetime.now(datetime.timezone.utc).isoformat()
    bearer = token()
    status, body = get('/api/oauth/usage', bearer)
    result = {'observed_at': observed_at, 'usage_status': status}
    if status == 200 and isinstance(body, dict):
        result['usage'] = usage_view(body)
    elif status == 401:
        result['usage'] = 'unsupported-until-refresh'
    else:
        result['usage'] = 'error'
    status, body = get('/api/oauth/profile', bearer)
    result['profile_status'] = status
    result['pool'] = profile_view(body) if status == 200 else ('unsupported-until-refresh' if status == 401 else 'error')
    json.dump(result, sys.stdout, indent=1)
    sys.stdout.write('\n')


if __name__ == '__main__':
    main()
