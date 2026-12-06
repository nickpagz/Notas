<?php
/**
 * Front-end editing: edit a note in place in the reading pane.
 *
 * Modelled on Taha Paksu's Frontend Block Editor: a small editor built from
 * core's block editor packages (no wp-admin, no iframe), so the note looks
 * the same while you edit it. Notas-specific parts: it works on notes
 * loaded by AJAX navigation, saves quietly while you type with one
 * revision per editing session, and refuses to overwrite a note that
 * changed elsewhere since you started.
 *
 * The page only carries a small loader and the Edit button. The block
 * editor's scripts and styles load the first time you press Edit: the
 * loader asks /notas/v1/editor-assets for what it needs, minus whatever
 * the page already has, and loads it in dependency order.
 *
 * @package Notas
 */

// Mark notes the current user can edit, so the Edit button only shows on those.
// Body classes travel with AJAX navigation (see assets/js/post-navigation.js).
if ( ! function_exists( 'notas_front_editor_body_class' ) ) :
	function notas_front_editor_body_class( $classes ) {
		$note_id = notas_current_note_id();
		if ( $note_id && current_user_can( 'edit_post', $note_id ) ) {
			$classes[] = 'notas-can-edit';
		}
		return $classes;
	}
endif;
add_filter( 'body_class', 'notas_front_editor_body_class' );

// The loader and the editor's own small stylesheet, for anyone who can edit posts.
if ( ! function_exists( 'notas_enqueue_front_editor' ) ) :
	function notas_enqueue_front_editor() {
		if ( is_admin() || ! current_user_can( 'edit_posts' ) ) {
			return;
		}

		wp_enqueue_script(
			'notas-front-editor-loader',
			get_template_directory_uri() . '/assets/js/front-editor-loader.js',
			array( 'wp-api-fetch', 'wp-i18n' ),
			(string) filemtime( get_theme_file_path( 'assets/js/front-editor-loader.js' ) ),
			true
		);
		wp_set_script_translations( 'notas-front-editor-loader', 'notas' );
		wp_localize_script(
			'notas-front-editor-loader',
			'notasEditorLoader',
			array(
				'canCreate'  => current_user_can( get_post_type_object( 'post' )->cap->create_posts ),
				'canPublish' => current_user_can( get_post_type_object( 'post' )->cap->publish_posts ),
			)
		);

		wp_enqueue_style(
			'notas-front-editor',
			get_template_directory_uri() . '/assets/css/front-editor.css',
			array( 'notas-follow-up-picker' ),
			(string) filemtime( get_theme_file_path( 'assets/css/front-editor.css' ) )
		);

		notas_declare_front_editor_modules();
	}
endif;
add_action( 'wp_enqueue_scripts', 'notas_enqueue_front_editor' );

// Some editor scripts import script modules (e.g. the Math block's LaTeX
// converter). Script modules resolve through the page's import map, which
// WordPress only fills from scripts printed with the page. This empty
// placeholder declares those module dependencies, so the map lists them
// without loading any editor code.
if ( ! function_exists( 'notas_declare_front_editor_modules' ) ) :
	function notas_declare_front_editor_modules() {
		$scripts = wp_scripts();
		notas_register_front_editor_script();

		$pending = array( 'notas-front-editor' );
		$seen    = array();
		$modules = array();
		while ( $pending ) {
			$handle = array_pop( $pending );
			if ( isset( $seen[ $handle ] ) || empty( $scripts->registered[ $handle ] ) ) {
				continue;
			}
			$seen[ $handle ] = true;

			foreach ( (array) $scripts->get_data( $handle, 'module_dependencies' ) as $module ) {
				$id = is_array( $module ) ? ( $module['id'] ?? '' ) : $module;
				if ( is_string( $id ) && '' !== $id ) {
					$modules[ $id ] = array(
						'id'     => $id,
						'import' => 'dynamic',
					);
				}
			}
			$pending = array_merge( $pending, $scripts->registered[ $handle ]->deps );
		}

		if ( $modules ) {
			wp_register_script( 'notas-editor-modules', false, array(), null ); // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion
			$scripts->add_data( 'notas-editor-modules', 'module_dependencies', array_values( $modules ) );
			wp_enqueue_script( 'notas-editor-modules' );
		}
	}
endif;

// The editor itself: registered here, loaded on demand through the manifest below.
if ( ! function_exists( 'notas_register_front_editor_script' ) ) :
	function notas_register_front_editor_script() {
		wp_register_script(
			'notas-front-editor',
			get_template_directory_uri() . '/assets/js/front-editor.js',
			array(
				'wp-api-fetch',
				'wp-block-editor',
				'wp-block-library',
				'wp-blocks',
				'wp-components',
				'wp-core-data',
				'wp-data',
				'wp-element',
				'wp-format-library',
				'wp-hooks',
				'wp-i18n',
				'wp-keyboard-shortcuts',
				'wp-media-utils',
				'notas-follow-up-picker',
			),
			(string) filemtime( get_theme_file_path( 'assets/js/front-editor.js' ) ),
			true
		);
		wp_set_script_translations( 'notas-front-editor', 'notas' );
	}
endif;

// Turn a registered src into the URL WordPress would print.
if ( ! function_exists( 'notas_dependency_url' ) ) :
	function notas_dependency_url( $dependencies, $item, $filter ) {
		$src = $item->src;
		if ( ! $src ) {
			return null;
		}
		if ( ! preg_match( '|^(https?:)?//|', $src ) && ! ( $dependencies->content_url && 0 === strpos( $src, $dependencies->content_url ) ) ) {
			$src = $dependencies->base_url . $src;
		}
		$ver = false === $item->ver ? $dependencies->default_version : $item->ver;
		if ( null !== $ver && '' !== $ver ) {
			$src = add_query_arg( 'ver', $ver, $src );
		}
		return esc_url_raw( apply_filters( $filter, $src, $item->handle ) );
	}
endif;

// Everything the editor needs that the page doesn't already have, in load order.
if ( ! function_exists( 'notas_front_editor_manifest' ) ) :
	function notas_front_editor_manifest( array $have_scripts, array $have_styles ) {
		if ( ! function_exists( 'get_block_editor_server_block_settings' ) ) {
			require_once ABSPATH . 'wp-admin/includes/post.php';
		}
		require_once ABSPATH . WPINC . '/media-template.php';

		$scripts = wp_scripts();
		$styles  = wp_styles();
		notas_register_front_editor_script();

		$settings = get_block_editor_settings(
			array(),
			new WP_Block_Editor_Context( array( 'name' => 'notas/front-editor' ) )
		);

		// The page already has the theme's styles; the editor isn't iframed.
		unset( $settings['styles'], $settings['defaultEditorStyles'], $settings['__unstableResolvedAssets'] );

		wp_add_inline_script(
			'notas-front-editor',
			'window.notasFrontEditor = ' . wp_json_encode( array( 'settings' => $settings ) ) . ';',
			'before'
		);

		// Block definitions and categories, as wp-admin provides them. Must run
		// right after wp-blocks loads and before any block registers.
		$bootstrap = sprintf(
			'wp.blocks.setCategories( %s ); wp.blocks.unstable__bootstrapServerSideBlockDefinitions( %s );',
			wp_json_encode( $settings['blockCategories'] ?? get_default_block_categories() ),
			wp_json_encode( get_block_editor_server_block_settings() )
		);

		$script_handles = array( 'notas-front-editor' );
		$style_handles  = array( 'wp-components', 'wp-block-editor', 'wp-format-library' );

		// Editor scripts for blocks registered on the server, such as the Checklist.
		foreach ( WP_Block_Type_Registry::get_instance()->get_all_registered() as $block_type ) {
			$script_handles = array_merge( $script_handles, $block_type->editor_script_handles );
		}

		// The Media Library: its scripts, styles and templates.
		$queued_scripts = $scripts->queue;
		$queued_styles  = $styles->queue;
		wp_enqueue_media();
		$script_handles = array_merge( $script_handles, array_diff( $scripts->queue, $queued_scripts ) );
		$style_handles  = array_merge( $style_handles, array_diff( $styles->queue, $queued_styles ) );

		ob_start();
		wp_print_media_templates();
		$templates = ob_get_clean();

		// Resolve load order, then drop what the page already has.
		$scripts->to_do = array();
		$scripts->all_deps( array_unique( $script_handles ) );
		$script_order   = $scripts->to_do;
		$scripts->to_do = array();

		$entries = array();
		if ( in_array( 'wp-blocks', $have_scripts, true ) ) {
			$entries[] = array( 'inline' => $bootstrap );
		}

		foreach ( $script_order as $handle ) {
			if ( in_array( $handle, $have_scripts, true ) || empty( $scripts->registered[ $handle ] ) ) {
				continue;
			}
			$item   = $scripts->registered[ $handle ];
			$before = array_filter(
				array(
					$scripts->get_data( $handle, 'data' ),
					$scripts->print_translations( $handle, false ),
					$scripts->get_inline_script_data( $handle, 'before' ),
				)
			);

			$entries[] = array(
				'handle' => $handle,
				'src'    => notas_dependency_url( $scripts, $item, 'script_loader_src' ),
				'before' => implode( "\n", $before ),
				'after'  => $scripts->get_inline_script_data( $handle, 'after' ),
			);

			if ( 'wp-blocks' === $handle ) {
				$entries[] = array( 'inline' => $bootstrap );
			}
		}

		$styles->to_do = array();
		$styles->all_deps( array_unique( $style_handles ) );
		$style_order   = $styles->to_do;
		$styles->to_do = array();

		$style_entries = array();
		foreach ( $style_order as $handle ) {
			if ( in_array( $handle, $have_styles, true ) || empty( $styles->registered[ $handle ] ) ) {
				continue;
			}
			$after           = $styles->get_data( $handle, 'after' );
			$style_entries[] = array(
				'handle' => $handle,
				'href'   => notas_dependency_url( $styles, $styles->registered[ $handle ], 'style_loader_src' ),
				'after'  => is_array( $after ) ? implode( "\n", $after ) : '',
			);
		}

		return array(
			'scripts'   => $entries,
			'styles'    => $style_entries,
			'templates' => $templates,
		);
	}
endif;

// POST /notas/v1/editor-assets { scripts: [handles on the page], styles: [...] }
if ( ! function_exists( 'notas_register_front_editor_route' ) ) :
	function notas_register_front_editor_route() {
		register_rest_route(
			'notas/v1',
			'/editor-assets',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'permission_callback' => function () {
					return current_user_can( 'edit_posts' );
				},
				'args'                => array(
					'scripts' => array(
						'type'    => 'array',
						'items'   => array( 'type' => 'string' ),
						'default' => array(),
					),
					'styles'  => array(
						'type'    => 'array',
						'items'   => array( 'type' => 'string' ),
						'default' => array(),
					),
				),
				'callback'            => function ( WP_REST_Request $request ) {
					return rest_ensure_response(
						notas_front_editor_manifest(
							array_map( 'sanitize_key', (array) $request['scripts'] ),
							array_map( 'sanitize_key', (array) $request['styles'] )
						)
					);
				},
			)
		);
	}
endif;
add_action( 'rest_api_init', 'notas_register_front_editor_route' );

// While you type, the editor saves with ?notas_quiet_save=1: those saves skip
// the revision. Pressing Done saves once more without it, leaving one revision
// for the whole editing session.
if ( ! function_exists( 'notas_front_editor_quiet_save' ) ) :
	function notas_front_editor_quiet_save( $response, $handler, $request ) {
		if (
			$request->get_param( 'notas_quiet_save' )
			&& 'POST' === $request->get_method()
			&& preg_match( '#^/wp/v2/(posts|pages)/\d+$#', $request->get_route() )
		) {
			remove_action( 'post_updated', 'wp_save_post_revision', 10 );
			add_filter( 'rest_request_after_callbacks', 'notas_front_editor_restore_revisions', 10, 1 );
		}
		return $response;
	}
endif;
add_filter( 'rest_request_before_callbacks', 'notas_front_editor_quiet_save', 10, 3 );

if ( ! function_exists( 'notas_front_editor_restore_revisions' ) ) :
	function notas_front_editor_restore_revisions( $response ) {
		add_action( 'post_updated', 'wp_save_post_revision', 10, 1 );
		remove_filter( 'rest_request_after_callbacks', 'notas_front_editor_restore_revisions', 10 );
		return $response;
	}
endif;
