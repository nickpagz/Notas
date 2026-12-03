<?php
/**
 * Dark mode for visitors.
 *
 * The site's colours (the Light or Dark style chosen in the Site Editor)
 * are what a first-time visitor sees. The Dark Mode Toggle block lets
 * anyone switch to the other scheme; the choice is kept in their
 * browser's localStorage and applied before the page is drawn, as a
 * notas-scheme-light or notas-scheme-dark class on <html>. Only the other
 * scheme's palette is printed, so the site's own colours (including any
 * edits made in the Site Editor) stay as they are.
 *
 * @package Notas
 */

// Register the Dark Mode Toggle block
if ( ! function_exists( 'notas_register_color_scheme_toggle' ) ) :
	function notas_register_color_scheme_toggle() {
		register_block_type( get_theme_file_path( 'blocks/color-scheme-toggle' ) );
	}
endif;
add_action( 'init', 'notas_register_color_scheme_toggle' );

// The site's own scheme: dark when its base (background) colour is dark
if ( ! function_exists( 'notas_default_color_scheme' ) ) :
	function notas_default_color_scheme() {
		$palette = wp_get_global_settings( array( 'color', 'palette' ) );
		$base    = '#ffffff';

		foreach ( array( 'theme', 'custom' ) as $origin ) {
			foreach ( (array) ( $palette[ $origin ] ?? array() ) as $color ) {
				if ( isset( $color['slug'], $color['color'] ) && 'base' === $color['slug'] ) {
					$base = $color['color'];
				}
			}
		}

		$hex = ltrim( (string) $base, '#' );
		if ( 3 === strlen( $hex ) ) {
			$hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
		}
		if ( ! preg_match( '/^[0-9a-f]{6}$/i', $hex ) ) {
			return 'light';
		}

		$luminance = ( 0.2126 * hexdec( substr( $hex, 0, 2 ) ) + 0.7152 * hexdec( substr( $hex, 2, 2 ) ) + 0.0722 * hexdec( substr( $hex, 4, 2 ) ) ) / 255;

		return $luminance < 0.5 ? 'dark' : 'light';
	}
endif;

// Apply the visitor's saved choice, or the site's scheme, before first paint
if ( ! function_exists( 'notas_color_scheme_script' ) ) :
	function notas_color_scheme_script() {
		wp_print_inline_script_tag(
			sprintf(
				"(function(){var d=%s,s,r=document.documentElement;try{s=localStorage.getItem('notas-color-scheme')}catch(e){}r.setAttribute('data-notas-scheme-default',d);r.classList.add('notas-scheme-'+(s==='dark'||s==='light'?s:d))})();",
				wp_json_encode( notas_default_color_scheme() )
			)
		);
	}
endif;
add_action( 'wp_head', 'notas_color_scheme_script', 1 );

// The other scheme's palette, from theme.json (light) or styles/dark.json
if ( ! function_exists( 'notas_color_scheme_styles' ) ) :
	function notas_color_scheme_styles() {
		$default = notas_default_color_scheme();
		$other   = 'dark' === $default ? 'light' : 'dark';
		$file    = 'dark' === $other ? 'styles/dark.json' : 'theme.json';
		$data    = wp_json_file_decode( get_theme_file_path( $file ), array( 'associative' => true ) );
		$palette = $data['settings']['color']['palette'] ?? array();

		$properties = array();
		foreach ( $palette as $color ) {
			if ( isset( $color['slug'], $color['color'] ) ) {
				$properties[] = sprintf( '--wp--preset--color--%s:%s', sanitize_key( $color['slug'] ), $color['color'] );
			}
		}
		$properties[] = 'color-scheme:' . $other;

		$css  = sprintf( ':root.notas-scheme-%s{%s}', $other, implode( ';', $properties ) );
		$css .= sprintf( ':root.notas-scheme-%1$s{color-scheme:%1$s}', $default );

		wp_add_inline_style( 'notas-custom', $css );
	}
endif;
add_action( 'wp_enqueue_scripts', 'notas_color_scheme_styles', 20 );
