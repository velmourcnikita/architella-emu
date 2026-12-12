# DNS for architella.xyz on GitHub Pages

At the registrar, replace any existing records for these names with:

| Type | Name | Value |
| --- | --- | --- |
| A | `@` | `185.199.108.153` |
| A | `@` | `185.199.109.153` |
| A | `@` | `185.199.110.153` |
| A | `@` | `185.199.111.153` |
| CNAME | `www` | `velmourcnikita.github.io` |

AAAA records, if the registrar requires them:

| Type | Name | Value |
| --- | --- | --- |
| AAAA | `@` | `2606:50c0:8000::153` |
| AAAA | `@` | `2606:50c0:8001::153` |
| AAAA | `@` | `2606:50c0:8002::153` |
| AAAA | `@` | `2606:50c0:8003::153` |

Set TTL to 3600 or the registrar minimum. Do not add a CNAME on `@` alongside A records: GitHub Pages needs the four A records at the apex.

Verify with:

```powershell
Resolve-DnsName architella.xyz -Type A
Resolve-DnsName www.architella.xyz -Type CNAME
curl.exe -I https://architella.xyz
```

After the first successful deploy, enable **Enforce HTTPS** under Settings → Pages. The `CNAME` file in `docs/` is what GitHub Pages uses to accept the custom domain; the DNS records above are what direct traffic there.
