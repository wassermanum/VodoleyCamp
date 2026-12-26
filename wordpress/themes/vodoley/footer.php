<?php defined('ABSPATH') || exit; ?>
</main>
<footer>
    <div class="wrap foot-inner">
        <?php vdt_brand(); ?>
        <nav aria-label="Меню в подвале"><?php vdt_menu('footer'); ?></nav>
    </div>
</footer>
<?php get_template_part('parts/viewer'); ?>
<?php wp_footer(); ?>
</body>
</html>
