-- Откат 20261231110000_link_client_qr: вид QR-кодов клиенту не отдаём, на его экране коды станут обычными чёрными.
drop function if exists public.link_qr_looks(uuid);
