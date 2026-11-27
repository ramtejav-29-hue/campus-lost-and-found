# Free Hosting Review

Reviewed 2026-11-27 for the current CampusConnect implementation. The API uses Node.js/Express, MongoDB Atlas through `MONGODB_URI`, and local filesystem storage for uploaded images. Atlas is the persistent database; an application host must still provide outbound access to Atlas. Production cookies require HTTPS.

## Comparison

| Option | Node/Express | Persistent database | Uploaded images | Free-tier limitations | Assessment |
|---|---|---|---|---|---|
| Oracle Cloud Infrastructure Always Free VM | Yes, self-managed Linux VM | Keep the existing MongoDB Atlas cluster | Yes, on the VM boot/block volume; set `UPLOAD_DIR` to a persistent path | Requires Oracle account verification with a payment card; limited free compute/storage and home-region capacity; idle instances may be reclaimed; OS updates, firewall, deployment, monitoring, backups, and TLS are the owner's responsibility | Best no-subscription fit for the current code if the account is eligible and a trusted HTTPS hostname is available. Technically supports app, Atlas, and durable uploads, but does not provide production availability guarantees. |
| Render Free Web Service | Yes, managed Node service and HTTPS URL | Yes, if the existing Atlas cluster is reachable and allowlisted | **No** with the current file-based upload implementation: local changes are lost on restart, redeploy, or spin-down | Sleeps after 15 minutes without inbound traffic; wake-up takes about a minute; no persistent disk | Not a complete fit without changing upload storage to a persistent external store or MongoDB GridFS. |
| Railway Free | Yes, managed app with HTTPS | Yes, with the existing Atlas cluster | A volume is available, but limited to 0.5 GB | Free plan has $1 monthly usage credit; resource usage can exhaust it and stop workloads. Trial volumes are deleted 30 days after trial credits expire. | Can demonstrate the workflow briefly, but storage and runtime continuity are too constrained to recommend as a durable zero-cost host. |
| Render paid small Web Service | Yes, managed Node service and HTTPS URL | Yes, with the existing Atlas cluster | Yes, with a paid persistent disk | Current listed small instance price is $7/month plus $0.25 per GB/month for disk storage, before any applicable taxes or bandwidth | Easiest managed option with current local-file uploads. Prepared as an optional fallback only; it has not been provisioned. |
| Railway Hobby | Yes, managed app with HTTPS | Yes, with the existing Atlas cluster | Yes, using a volume | $5/month minimum usage commitment; overages can cost more | Paid alternative; not provisioned. |

## Recommendation

For a no-subscription demonstration, OCI Always Free is the only reviewed option that can host the existing filesystem-based image uploads on persistent VM storage while retaining Atlas as the persistent database. It is self-managed and not a strong always-on production service: Oracle documents idle-instance reclamation and account/region capacity constraints. The VM must be hardened and maintained, HTTPS must be configured using a trusted hostname, and Atlas must allowlist only the VM's actual egress IP.

Oracle's Free Tier requires a credit/debit card for identity verification and may place a temporary authorization hold; Oracle says the verification hold is not an actual charge. Free resources must remain within Always Free limits. No account has been created, no payment method has been entered, and no resource has been provisioned.

MongoDB Atlas remains a separate service in every comparison above. The existing Atlas cluster is the intended persistent database, but its plan/tier and billing status were not visible from this workspace. Do not assume the database itself is free; verify its current Atlas tier and usage in the account before relying on a no-cost total.

Render Free and Railway Free can run the app against persistent Atlas data, but do not provide the durable storage and reliable runtime needed by the current upload implementation without limitations. Do not treat their free tier as equivalent to production persistence. Render's paid Blueprint remains available in `render.yaml`, but must not be applied without explicit payment approval.

## Evidence and release conditions

- Oracle lists Always Free compute and 200 GB total Always Free block-volume storage; its documentation warns that idle instances can be reclaimed and Always Free resources depend on home-region capacity.
- Render Free services have ephemeral filesystems and sleep after 15 minutes of inactivity; paid services can attach persistent disks.
- Railway Free/Trial volumes are limited to 0.5 GB; Trial volumes are deleted 30 days after trial credits expire, and the Free plan provides $1 in monthly usage credit.
- Existing Atlas connectivity from this local execution environment was not verified because outbound TCP to all three resolved Atlas hosts failed. Cloud-hosted connectivity must be tested from the provisioned host after its egress IP is allowlisted.
- OCI region, trusted HTTPS hostname, Atlas outbound allowlist, and account eligibility are not known. These must be confirmed before deployment; no URL or live health result is claimed.

## Official provider references

- [Oracle Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)
- [Oracle Free Tier FAQ and account verification](https://www.oracle.com/cloud/free/faq/)
- [Render Free service limits](https://render.com/docs/free)
- [Render persistent disks](https://render.com/docs/disks)
- [Railway plans and resource limits](https://docs.railway.com/pricing/plans)
- [Railway Free Trial and volume retention](https://docs.railway.com/pricing/free-trial)
- [Render paid web-service pricing](https://render.com/pricing)
- [Railway pricing](https://docs.railway.com/pricing)
