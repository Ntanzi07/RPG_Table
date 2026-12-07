-- name: GetLoginImage :one
SELECT login_image, login_image_x, login_image_y, login_image_zoom FROM app_settings WHERE id = 1;

-- Devolve a imagem anterior, para apagar o arquivo. FOR UPDATE: duas trocas ao mesmo tempo não deixam arquivo perdido.
-- name: SetLoginImage :one
WITH old AS (SELECT s.login_image FROM app_settings s WHERE s.id = 1 FOR UPDATE)
UPDATE app_settings a SET login_image = $1, login_image_x = $2, login_image_y = $3, login_image_zoom = $4
FROM old WHERE a.id = 1
RETURNING old.login_image;

-- name: SetLoginImageFocus :exec
UPDATE app_settings SET login_image_x = $1, login_image_y = $2, login_image_zoom = $3 WHERE id = 1;
