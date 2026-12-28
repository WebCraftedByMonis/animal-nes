#!/bin/bash
cd /var/www/animalwellness-wordpress
wp option update siteurl 'https://blog.animalwellness.shop' --allow-root
wp option update home 'https://blog.animalwellness.shop' --allow-root
wp search-replace 'https://animalwellness.shop' 'https://blog.animalwellness.shop' --dry-run --allow-root
wp search-replace 'http://animalwellness.shop' 'https://blog.animalwellness.shop' --dry-run --allow-root
wp search-replace 'https://animalwellness.shop' 'https://blog.animalwellness.shop' --allow-root
wp search-replace 'http://animalwellness.shop' 'https://blog.animalwellness.shop' --allow-root
wp post update $(wp post list --post_type=page --name=shop --field=ID --allow-root) --post_status=draft --allow-root
wp post update $(wp post list --post_type=page --name=cart --field=ID --allow-root) --post_status=draft --allow-root
wp post update $(wp post list --post_type=page --name=checkout --field=ID --allow-root) --post_status=draft --allow-root
wp post update $(wp post list --post_type=page --name=my-account --field=ID --allow-root) --post_status=draft --allow-root
wp post update $(wp post list --post_type=page --name=home --field=ID --allow-root) --post_status=draft --allow-root
wp plugin deactivate woocommerce --allow-root
wp post list --post_type=post --post_status=publish --fields=ID,post_title,post_name --allow-root
wp post list --post_type=page --post_status=publish --fields=ID,post_title,post_name --allow-root
echo "WordPress migration complete."
